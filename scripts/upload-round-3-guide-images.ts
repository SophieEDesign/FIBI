/**
 * Upload round 3 guide photos to the public screenshots bucket.
 * Prints public URLs only. Does not print credentials.
 *
 *   npx tsx scripts/upload-round-3-guide-images.ts
 */
import { existsSync, readdirSync, readFileSync } from 'fs'
import path from 'path'
import { createClient } from '@supabase/supabase-js'

function loadLocalEnv() {
  const file = path.resolve(process.cwd(), '.env.local')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!match) continue
    const [, key, raw] = match
    if (process.env[key] !== undefined) continue
    process.env[key] = raw.trim().replace(/^(['"])(.*)\1$/, '$2')
  }
}

async function main() {
  loadLocalEnv()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Missing Supabase URL or service role key')

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const dir = path.resolve(process.cwd(), 'public/editorial/guides')
  const files = readdirSync(dir).filter((name) => name.endsWith('.jpg')).sort()
  const bucket = admin.storage.from('screenshots')

  for (const file of files) {
    const storagePath = `guides/${file}`
    const { error } = await bucket.upload(storagePath, readFileSync(path.join(dir, file)), {
      contentType: 'image/jpeg',
      cacheControl: '86400',
      upsert: true,
    })
    if (error) throw new Error(`Could not upload ${storagePath}: ${error.message}`)
    console.log(`${file} ${bucket.getPublicUrl(storagePath).data.publicUrl}`)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
