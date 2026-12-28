/**
 * Give FIBI's editorial boards a cover photo and a photo for each place.
 *
 *   npm run seed:editorial-board-images             # dry run
 *   npm run seed:editorial-board-images -- --apply  # write
 *
 * Photos also become each experience's media, so Discover shows the same image
 * with its credit. Re-running replaces only images this script owns.
 */
import { existsSync, readFileSync } from 'fs'
import path from 'path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  BOARD_PHOTO_CREDITS,
  boardImagePath,
  editorialPlaceImageKey,
  isSeededBoardImage,
  type BoardPhotoCredit,
} from '../src/lib/board-photo-credits'
import { EDITORIAL_COLLECTIONS } from '../src/lib/experiences/editorial-collections'
import type { ExperienceMediaLicense } from '../src/types/database'

const IMAGES_DIR = path.resolve(process.cwd(), 'scripts/board-images')

type Board = { id: string; user_id: string; public_slug: string; cover_image_url: string | null }
type Item = { id: string; itinerary_id: string; experience_id: string; thumbnail_url: string | null }
type Experience = { id: string; slug: string; name: string }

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

/** Fill gaps, refresh our own images and replace automatic link previews. Keep chosen photos. */
function canSetThumbnail(item: Item): boolean {
  if (!item.thumbnail_url) return true
  return isSeededBoardImage(item.thumbnail_url) || item.thumbnail_url.includes(`/thumbs/${item.id}.`)
}

function canSetCover(board: Board): boolean {
  const cover = board.cover_image_url
  return !cover || cover.startsWith('/editorial/') || isSeededBoardImage(cover)
}

function licenseType(license: string): ExperienceMediaLicense {
  if (license === 'Public domain') return 'public_domain'
  if (license.startsWith('CC0')) return 'cc0'
  if (license.startsWith('CC BY-SA')) return 'cc_by_sa'
  if (license.startsWith('CC BY')) return 'cc_by'
  throw new Error(`Unsupported licence: ${license}`)
}

function mediaRow(experience: Experience, storagePath: string, url: string, credit: BoardPhotoCredit) {
  return {
    experience_id: experience.id,
    display_order: 0,
    image_url: url,
    storage_path: storagePath,
    alt_text: experience.name,
    photographer_name: credit.author,
    source_name: credit.source,
    source_url: credit.sourceUrl ?? null,
    license_type: licenseType(credit.license),
    license_url: credit.licenseUrl ?? null,
    attribution_text: `Photo by ${credit.author} / ${credit.source}`,
    altered_note: 'Cropped to fit',
  }
}

async function uploadImage(admin: SupabaseClient, ownerId: string, key: string): Promise<string> {
  const storagePath = boardImagePath(ownerId, key)
  const bucket = admin.storage.from('screenshots')
  const { error } = await bucket.upload(storagePath, readFileSync(path.join(IMAGES_DIR, `${key}.jpg`)), {
    contentType: 'image/jpeg',
    cacheControl: '86400',
    upsert: true,
  })
  if (error) throw new Error(`Could not upload ${storagePath}: ${error.message}`)
  return bucket.getPublicUrl(storagePath).data.publicUrl
}

function check<T>({ data, error }: { data: T; error: { message: string } | null }, what: string): T {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

async function main() {
  const apply = process.argv.includes('--apply')
  loadLocalEnv()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.')
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

  const slugs = EDITORIAL_COLLECTIONS.map((c) => c.slug)
  const boards = check(
    await admin.from('itineraries').select('id, user_id, public_slug, cover_image_url').in('public_slug', slugs),
    'Load boards'
  ) as Board[]
  if (boards.length === 0) throw new Error('No editorial boards found.')

  const owners = [...new Set(boards.map((b) => b.user_id))]
  if (owners.length > 1) throw new Error('Editorial boards have more than one owner.')
  const ownerId = owners[0]

  const items = check(
    await admin
      .from('saved_items')
      .select('id, itinerary_id, experience_id, thumbnail_url')
      .in('itinerary_id', boards.map((b) => b.id))
      .not('experience_id', 'is', null),
    'Load places'
  ) as Item[]
  const experienceIds = [...new Set(items.map((i) => i.experience_id))]
  const experiences = check(
    await admin.from('experiences').select('id, slug, name').in('id', experienceIds),
    'Load experiences'
  ) as Experience[]
  const media = check(
    await admin.from('experience_media').select('id, experience_id, image_url').in('experience_id', experienceIds),
    'Load experience media'
  ) as Array<{ id: string; experience_id: string; image_url: string }>

  const uploads = new Map<string, string>()
  const ensureUpload = async (imageKey: string) => {
    const cached = uploads.get(imageKey)
    if (cached) return cached
    const uploaded = await uploadImage(admin, ownerId, imageKey)
    uploads.set(imageKey, uploaded)
    return uploaded
  }

  const byId = new Map(experiences.map((e) => [e.id, e]))
  const imageFor = new Map<string, string>()
  const missing: string[] = []
  for (const experience of experiences) {
    const imageKey = editorialPlaceImageKey(experience.slug)
    if (imageKey) imageFor.set(experience.id, imageKey)
    else missing.push(experience.slug)
  }
  for (const imageKey of [...imageFor.values(), ...boards.map((b) => `heroes/${b.public_slug}`)]) {
    if (!existsSync(path.join(IMAGES_DIR, `${imageKey}.jpg`))) {
      throw new Error(`Missing scripts/board-images/${imageKey}.jpg`)
    }
  }

  for (const board of boards) {
    const boardItems = items.filter((i) => i.itinerary_id === board.id)
    const writable = boardItems.filter((i) => imageFor.has(i.experience_id) && canSetThumbnail(i))
    console.log(
      `${board.public_slug}: ${writable.length}/${boardItems.length} places, cover ${canSetCover(board) ? 'set' : 'kept'}`
    )
    if (!apply) continue
    if (canSetCover(board)) {
      const cover = await ensureUpload(`heroes/${board.public_slug}`)
      if (cover !== board.cover_image_url) {
        check(await admin.from('itineraries').update({ cover_image_url: cover }).eq('id', board.id), 'Set cover')
      }
    }
    for (const item of writable) {
      const thumbnail = await ensureUpload(imageFor.get(item.experience_id)!)
      if (thumbnail !== item.thumbnail_url) {
        check(await admin.from('saved_items').update({ thumbnail_url: thumbnail }).eq('id', item.id), 'Set photo')
      }
    }
  }

  let mediaCount = 0
  for (const [experienceId, imageKey] of imageFor) {
    const credit = BOARD_PHOTO_CREDITS[imageKey]
    if (!credit) continue
    const existing = media.filter((m) => m.experience_id === experienceId)
    const own = existing.find((m) => isSeededBoardImage(m.image_url))
    if (existing.length > 0 && !own) continue
    mediaCount++
    if (!apply) continue
    const row = mediaRow(byId.get(experienceId)!, boardImagePath(ownerId, imageKey), await ensureUpload(imageKey), credit)
    check(
      own
        ? await admin.from('experience_media').update(row).eq('id', own.id)
        : await admin.from('experience_media').insert(row),
      `Save media for ${row.alt_text}`
    )
  }

  console.log(`${mediaCount} experiences with credited media.`)
  if (missing.length > 0) console.log(`No curated image for: ${missing.join(', ')}`)
  console.log(apply ? 'Done.' : 'Dry run. Add --apply to write.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
