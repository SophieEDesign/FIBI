'use client'

import { useEffect, useMemo, useState } from 'react'
import { findBrandTripCovers } from '@/lib/brand-assets'
import { createClient } from '@/lib/supabase/client'

/** Uploaded trip covers that turn out to be FIBI brand images. */
export function useBrandTripCovers(itineraries: Array<{ cover_image_url?: string | null }>, initial?: string[]) {
  const [covers, setCovers] = useState<string[]>(initial ?? [])
  const key = itineraries
    .map((i) => i.cover_image_url)
    .filter((url): url is string => !!url && url.includes('/trip-covers/'))
    .sort()
    .join('\n')
  const [checkedKey, setCheckedKey] = useState<string | null>(initial ? key : null)

  useEffect(() => {
    if (!key || key === checkedKey) return
    let cancelled = false
    void findBrandTripCovers(createClient(), key.split('\n')).then((found) => {
      if (cancelled) return
      setCovers(found)
      setCheckedKey(key)
    })
    return () => {
      cancelled = true
    }
  }, [key, checkedKey])

  const set = useMemo(() => new Set(covers), [covers])
  const forget = (url: string) => setCovers((prev) => prev.filter((c) => c !== url))
  return { brandCovers: set, forgetBrandCover: forget }
}
