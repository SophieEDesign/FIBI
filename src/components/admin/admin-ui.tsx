'use client'

import { getAdminAuthHeaders } from '@/lib/admin-auth-headers'

export const ADMIN_CARD =
  'rounded-[14px] border border-[#E5E5E5] bg-white p-5 shadow-[0_1px_2px_rgba(26,26,24,0.06),0_8px_24px_rgba(46,70,120,0.08)]'
export const BTN_PRIMARY =
  'rounded-full bg-[#2E9EE8] px-4 py-2 text-sm font-medium text-white transition-opacity duration-[130ms] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50'
export const BTN_SECONDARY =
  'rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm font-medium text-[#17181A] hover:bg-[#FAF8F3] disabled:cursor-not-allowed disabled:opacity-50'
export const INPUT =
  'w-full min-w-0 rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-sm text-[#17181A] focus:border-[#2E9EE8] focus:outline-none focus:ring-2 focus:ring-[#2E9EE8]/30'
export const TEXTAREA =
  'w-full min-w-0 rounded-[14px] border border-[#E5E5E5] bg-white px-4 py-2 text-sm text-[#17181A] focus:border-[#2E9EE8] focus:outline-none focus:ring-2 focus:ring-[#2E9EE8]/30'
export const CHIP = 'inline-flex items-center gap-1 rounded-full bg-[#F1EEE6] px-2.5 py-0.5 text-xs text-[#5C574C]'

export class AdminFetchError extends Error {
  constructor(message: string, public schemaMissing = false) {
    super(message)
  }
}

/** Calls an admin API as the signed-in admin and throws a readable message on failure. */
export async function adminFetch<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response
  try {
    const headers = await getAdminAuthHeaders()
    res = await fetch(url, {
      method,
      credentials: 'include',
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new AdminFetchError("That didn't work. Try again.")
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = typeof data.error === 'string' && res.status !== 500 ? data.error : "That didn't work. Try again."
    throw new AdminFetchError(message, data.schema_missing === true)
  }
  return data as T
}

export function errorText(err: unknown): string {
  return err instanceof AdminFetchError ? err.message : "That didn't work. Try again."
}

export async function downloadCsv(url: string) {
  let res: Response
  try {
    res = await fetch(url, { credentials: 'include', headers: await getAdminAuthHeaders() })
  } catch {
    throw new AdminFetchError("That didn't work. Try again.")
  }
  if (!res.ok) throw new AdminFetchError("That didn't work. Try again.")
  const name = res.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'export.csv'
  const href = URL.createObjectURL(await res.blob())
  const link = document.createElement('a')
  link.href = href
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

export function formatDay(iso: string | null | undefined) {
  if (!iso) return '—'
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium text-[#5C574C]">{label}</span>
      {children}
    </label>
  )
}
