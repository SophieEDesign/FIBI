import { slugify } from '@/lib/slugify'
import type { CatalogueItem } from '@/lib/discover/types'

/** Lowercase words separated by single spaces, accents removed. */
export function normaliseText(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** True when `needle` appears in `haystack` as whole words. Both must be normalised. */
export function containsWords(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false
  return ` ${haystack} `.includes(` ${needle} `)
}

export function placeSlug(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim()
  if (!trimmed || !normaliseText(trimmed)) return ''
  return slugify(trimmed).slice(0, 60)
}

/** Split a place line such as "Tórshavn, Faroe Islands" into its parts. */
export function placeParts(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
}

/** The places an experience belongs to, most specific first. */
export function experiencePlaces(item: Pick<CatalogueItem, 'where' | 'city' | 'region'>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of [item.city, ...placeParts(item.where), item.region]) {
    const label = raw?.trim()
    const key = normaliseText(label)
    if (!label || !key || seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  return out
}

/** Countries nearly every save shares. They say little about taste. */
export const BROAD_PLACES = new Set(['united kingdom', 'uk', 'great britain', 'england', 'britain'])
