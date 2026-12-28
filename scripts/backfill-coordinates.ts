/**
 * Ops: fill missing map coordinates on catalogue experiences and editorial boards.
 *
 * 1. Look up and write a review file (changes nothing):
 *    npx tsx --env-file=.env.local scripts/backfill-coordinates.ts --out /tmp/coords.json
 *    Add --boards to limit the lookup to experiences used on editorial boards.
 * 2. Review the file, fix or delete any wrong rows, then apply it:
 *    npx tsx --env-file=.env.local scripts/backfill-coordinates.ts --apply /tmp/coords.json
 *
 * Existing coordinates are never overwritten. See docs/COORDINATES_PLAN.md.
 */
import { readFile, writeFile } from 'fs/promises'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { EDITORIAL_COLLECTIONS } from '../src/lib/experiences/editorial-collections'
import {
  createNominatimSearch,
  locateExperienceWithOsm,
  type OsmMatch,
} from '../src/lib/experiences/osm-geocode'

type ReviewRow = OsmMatch & { id: string; name: string; where: string | null }

function arg(flag: string): string | null {
  const index = process.argv.indexOf(flag)
  return index >= 0 ? process.argv[index + 1] || null : null
}

async function editorialBoardIds(admin: SupabaseClient): Promise<string[]> {
  const { data, error } = await admin
    .from('itineraries')
    .select('id')
    .in(
      'public_slug',
      EDITORIAL_COLLECTIONS.map((c) => c.slug)
    )
  if (error) throw error
  return (data || []).map((row) => row.id as string)
}

async function lookup(admin: SupabaseClient, out: string) {
  let query = admin
    .from('experiences')
    .select('id, name, venue_name, city, region, country_code, where_label, category')
    .or('latitude.is.null,longitude.is.null')
    .neq('status', 'archived')
    .order('country_code')
    .order('region')
    .order('city')

  if (process.argv.includes('--boards')) {
    const { data, error } = await admin
      .from('saved_items')
      .select('experience_id')
      .in('itinerary_id', await editorialBoardIds(admin))
      .not('experience_id', 'is', null)
    if (error) throw error
    query = query.in('id', [...new Set((data || []).map((row) => row.experience_id as string))])
  }

  const { data: experiences, error } = await query
  if (error) throw error

  const search = createNominatimSearch()
  const rows: ReviewRow[] = []
  const missed: string[] = []

  for (const experience of experiences || []) {
    const match = await locateExperienceWithOsm(experience, search)
    if (!match) {
      missed.push(experience.name)
      console.log(`miss  ${experience.name}`)
      continue
    }
    rows.push({ id: experience.id, name: experience.name, where: experience.where_label, ...match })
    console.log(`${match.precision.padEnd(5)} ${experience.name} -> ${match.label}`)
    await writeFile(out, JSON.stringify(rows, null, 2))
  }

  await writeFile(out, JSON.stringify(rows, null, 2))
  console.log(
    JSON.stringify(
      {
        place: rows.filter((r) => r.precision === 'place').length,
        area: rows.filter((r) => r.precision === 'area').length,
        missed,
      },
      null,
      2
    )
  )
}

async function apply(admin: SupabaseClient, file: string) {
  const rows = JSON.parse(await readFile(file, 'utf8')) as ReviewRow[]
  let updated = 0
  for (const row of rows) {
    const { data, error } = await admin
      .from('experiences')
      .update({ latitude: row.latitude, longitude: row.longitude })
      .eq('id', row.id)
      .or('latitude.is.null,longitude.is.null')
      .select('id')
    if (error) throw error
    updated += data?.length || 0
  }

  const { data: items, error } = await admin
    .from('saved_items')
    .select('id, experience_id, experiences(latitude, longitude)')
    .in('itinerary_id', await editorialBoardIds(admin))
    .or('latitude.is.null,longitude.is.null')
    .not('experience_id', 'is', null)
  if (error) throw error

  let copied = 0
  for (const item of items || []) {
    const linked = item.experiences as unknown as
      | { latitude: number | null; longitude: number | null }
      | null
    if (linked?.latitude == null || linked.longitude == null) continue
    const { error: copyError } = await admin
      .from('saved_items')
      .update({ latitude: linked.latitude, longitude: linked.longitude })
      .eq('id', item.id)
    if (copyError) throw copyError
    copied++
  }

  console.log(JSON.stringify({ experiencesUpdated: updated, boardPlacesUpdated: copied }, null, 2))
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

  const applyFile = arg('--apply')
  if (applyFile) return apply(admin, applyFile)

  const out = arg('--out')
  if (!out) throw new Error('Pass --out <file> to look up, or --apply <file> to save.')
  await lookup(admin, out)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
