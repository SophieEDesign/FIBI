export type BoardCoordItem = {
  latitude?: number | null
  longitude?: number | null
  formatted_address?: string | null
  location_city?: string | null
  location_country?: string | null
  experience_slug?: string | null
  title?: string | null
  place_name?: string | null
}

export type ExperienceCoordRow = {
  slug: string
  latitude: number | null
  longitude: number | null
  formatted_address?: string | null
  city?: string | null
}

export function hasFiniteCoords(item: {
  latitude?: number | null
  longitude?: number | null
}): boolean {
  const lat = Number(item.latitude)
  const lng = Number(item.longitude)
  return (
    item.latitude != null &&
    item.longitude != null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  )
}

/** Fill missing board-place coordinates from published directory experiences. */
export function mergeExperienceCoords<T extends BoardCoordItem>(
  items: T[],
  experiences: ExperienceCoordRow[]
): T[] {
  if (items.length === 0 || experiences.length === 0) return items
  const bySlug = new Map(experiences.map((row) => [row.slug, row]))

  return items.map((item) => {
    if (hasFiniteCoords(item) || !item.experience_slug) return item
    const experience = bySlug.get(item.experience_slug)
    if (!experience || !hasFiniteCoords(experience)) return item
    return {
      ...item,
      latitude: Number(experience.latitude),
      longitude: Number(experience.longitude),
      formatted_address: item.formatted_address || experience.formatted_address || null,
      location_city: item.location_city || experience.city || null,
    }
  })
}
