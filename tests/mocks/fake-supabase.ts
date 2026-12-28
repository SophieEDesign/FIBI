import { randomUUID } from 'crypto'

type Row = Record<string, any>

/** Small in-memory stand-in for the Supabase query builder. */
export function createFakeSupabase(seed: Record<string, Row[]> = {}, users: Row[] = []) {
  const tables: Record<string, Row[]> = {}
  for (const [name, rows] of Object.entries(seed)) tables[name] = rows.map((r) => ({ ...r }))
  const missingColumns = new Set<string>()
  const failingInserts = new Set<string>()
  const rpcs: Record<string, (args: any) => any> = {}

  const table = (name: string) => (tables[name] ??= [])

  function from(name: string) {
    const filters: ((row: Row) => boolean)[] = []
    let mode: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
    let payload: any
    let upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {}
    let columns = '*'
    let head = false
    let withCount = false
    let returning = false
    let range: [number, number] | null = null
    let limit: number | null = null
    let order: { col: string; asc: boolean } | null = null

    const run = () => {
      const rows = table(name)
      if (mode === 'select') {
        const missing = columns.split(',').map((c) => c.trim()).find((c) => missingColumns.has(`${name}.${c}`))
        if (missing) return { data: null, error: { message: `column ${missing} does not exist` }, count: null }
      }
      if (mode === 'insert') {
        if (failingInserts.has(name)) return { data: null, error: { message: 'insert failed' }, count: null }
        const list = (Array.isArray(payload) ? payload : [payload]).map((r: Row) => ({
          id: randomUUID(),
          sent_at: new Date().toISOString(),
          unsubscribe_token: randomUUID(),
          ...r,
        }))
        rows.push(...list)
        return { data: returning ? list : null, error: null, count: null }
      }
      if (mode === 'upsert') {
        const key = upsertOpts.onConflict || 'id'
        const existing = rows.find((r) => r[key] === payload[key])
        if (existing) {
          if (!upsertOpts.ignoreDuplicates) Object.assign(existing, payload)
        } else rows.push({ ...payload })
        return { data: null, error: null, count: null }
      }
      let matched = rows.filter((r) => filters.every((f) => f(r)))
      if (mode === 'update') {
        matched.forEach((r) => Object.assign(r, payload))
        return { data: returning ? matched.map((r) => ({ ...r })) : null, error: null, count: null }
      }
      if (mode === 'delete') {
        tables[name] = rows.filter((r) => !matched.includes(r))
        return { data: null, error: null, count: null }
      }
      const count = withCount ? matched.length : null
      if (order) {
        const { col, asc } = order
        matched = [...matched].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1))
      }
      if (range) matched = matched.slice(range[0], range[1] + 1)
      if (limit != null) matched = matched.slice(0, limit)
      return { data: head ? null : matched.map((r) => ({ ...r })), error: null, count }
    }

    const builder: any = {
      select(cols = '*', opts?: { count?: string; head?: boolean }) {
        columns = cols
        if (mode !== 'select') returning = true
        head = Boolean(opts?.head)
        withCount = Boolean(opts?.count)
        return builder
      },
      insert(value: any) { mode = 'insert'; payload = value; return builder },
      update(value: any) { mode = 'update'; payload = value; return builder },
      delete() { mode = 'delete'; return builder },
      upsert(value: any, opts = {}) { mode = 'upsert'; payload = value; upsertOpts = opts; return builder },
      eq(c: string, v: any) { filters.push((r) => r[c] === v); return builder },
      neq(c: string, v: any) { filters.push((r) => r[c] !== v); return builder },
      in(c: string, vs: any[]) { filters.push((r) => vs.includes(r[c])); return builder },
      is(c: string, v: any) { filters.push((r) => (r[c] ?? null) === v); return builder },
      not(c: string, op: string, v: any) {
        if (op === 'is') filters.push((r) => (r[c] ?? null) !== v)
        if (op === 'in') {
          const vs = String(v).replace(/[()]/g, '').split(',')
          filters.push((r) => !vs.includes(r[c]))
        }
        return builder
      },
      gte(c: string, v: any) { filters.push((r) => r[c] >= v); return builder },
      lte(c: string, v: any) { filters.push((r) => r[c] != null && r[c] <= v); return builder },
      lt(c: string, v: any) { filters.push((r) => r[c] != null && r[c] < v); return builder },
      gt(c: string, v: any) { filters.push((r) => r[c] > v); return builder },
      order(col: string, opts?: { ascending?: boolean }) { order = { col, asc: opts?.ascending !== false }; return builder },
      range(a: number, b: number) { range = [a, b]; return builder },
      limit(n: number) { limit = n; return builder },
      async maybeSingle() {
        const res = run()
        return { ...res, data: res.data?.[0] ?? null }
      },
      async single() {
        const res = run()
        const row = res.data?.[0] ?? null
        return { ...res, data: row, error: res.error ?? (row ? null : { message: 'no rows' }) }
      },
      then(resolve: any, reject: any) {
        return Promise.resolve().then(run).then(resolve, reject)
      },
    }
    return builder
  }

  const client = {
    from,
    async rpc(name: string, args: any) {
      const fn = rpcs[name]
      return fn ? { data: fn(args), error: null } : { data: null, error: { message: 'missing rpc' } }
    },
    auth: {
      admin: {
        async listUsers() { return { data: { users }, error: null } },
        async getUserById(id: string) {
          const user = users.find((u) => u.id === id)
          return { data: { user: user ?? null }, error: user ? null : { message: 'not found' } }
        },
        async updateUserById(id: string, attrs: Row) {
          const user = users.find((u) => u.id === id)
          if (user && attrs.app_metadata) user.app_metadata = { ...user.app_metadata, ...attrs.app_metadata }
          return { data: { user }, error: null }
        },
        async createUser(attrs: Row) {
          const user = { id: randomUUID(), email: attrs.email, created_at: new Date().toISOString() }
          users.push(user)
          table('profiles').push({ id: user.id, welcome_email_sent: false, marketing_opt_in: false })
          return { data: { user }, error: null }
        },
      },
    },
  }

  return { client: client as any, tables, table, users, missingColumns, failingInserts, rpcs }
}
