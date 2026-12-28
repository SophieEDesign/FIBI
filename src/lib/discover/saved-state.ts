import { isAnonymousUser } from '@/lib/anonymous-auth'
import { buildSavedIndex, isSavedExperience, type SavedIndex, type TasteSave } from '@/lib/discover/taste'
import type { CatalogueItem } from '@/lib/discover/types'
import { createClient } from '@/lib/supabase/server'

/** The signed-in person's saved experiences, read once per page. Null for guests. */
export async function loadSavedRows(): Promise<TasteSave[] | null> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user || isAnonymousUser(user)) return null
    const { data, error } = await supabase
      .from('saved_items')
      .select('experience_id, url, official_url')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1000)
    if (error || !data) return null
    return data as TasteSave[]
  } catch {
    return null
  }
}

/** Returns a check for whether an experience is already saved. */
export function savedChecker(rows: TasteSave[] | null, catalogue: CatalogueItem[]): (item: CatalogueItem) => boolean {
  if (!rows || rows.length === 0) return () => false
  const index: SavedIndex = buildSavedIndex(rows, catalogue)
  return (item) => isSavedExperience(item, index)
}
