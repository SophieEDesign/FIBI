import { redirect } from 'next/navigation'

type SearchParams = Record<string, string | string[] | undefined>

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

export default async function DiscoverSubmitRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const sp = await searchParams
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(sp)) {
    const text = one(value)
    if (text) out.set(key, text)
  }
  const qs = out.toString()
  redirect(qs ? `/suggest?${qs}` : '/suggest')
}
