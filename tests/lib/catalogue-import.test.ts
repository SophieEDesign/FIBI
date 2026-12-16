import { describe, expect, it } from 'vitest'
import {
  hasSourcedDates,
  mapCatalogueRow,
  mapPriceStatus,
  namesLikelyDuplicate,
  parseCatalogueCsv,
  parseMinorUnits,
  parseTags,
} from '@/lib/experiences/catalogue-import'

function row(overrides: Record<string, string> = {}) {
  return {
    slug: 'beaulieu-national-motor-museum',
    name: 'Beaulieu National Motor Museum',
    category: 'attraction',
    experience_type: 'place',
    region: 'Hampshire',
    city: 'Beaulieu',
    country: 'United Kingdom',
    country_code: 'GB',
    summary: 'Motoring history and grounds.',
    description: 'Explore motoring history.',
    tags: 'heritage;family;cars',
    suggested_duration: '4–6 hours',
    schedule_type: 'permanent',
    start_date: '',
    end_date: '',
    date_status: 'Not date-specific; check hours',
    official_url_candidate: 'https://www.beaulieu.co.uk/',
    booking_or_price_source: 'https://www.beaulieu.co.uk/plan-your-visit/ticket-prices/',
    currency: 'GBP',
    adult_ticket_minor: '2835',
    child_ticket_minor: '1665',
    age_free_under: '4',
    age_adult_from: '17',
    price_status: 'Published advance rate',
    price_note: 'On-day higher; check fees.',
    price_checked_on: '2026-12-15',
    date_source_url: '',
    parking_minor: '',
    default_nights: '0',
    other_costs_to_check: 'Travel; food; parking or local transport',
    image_search_url: 'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=Beaulieu',
    image_alt_text: 'Vintage cars inside the museum',
    image_url: '',
    photographer_name: '',
    license_type: '',
    license_url: '',
    media_status: 'Candidate search only; verify exact photo and licence',
    review_status: 'draft',
    ...overrides,
  }
}

describe('mapPriceStatus', () => {
  it('maps Unknown to unknown', () => {
    expect(mapPriceStatus('Unknown')).toBe('unknown')
    expect(mapPriceStatus('')).toBe('unknown')
  })

  it('maps free general admission to free', () => {
    expect(mapPriceStatus('Free general admission')).toBe('free')
  })

  it('maps published rates to estimated', () => {
    expect(mapPriceStatus('Published advance rate')).toBe('estimated')
    expect(mapPriceStatus('Published from rate')).toBe('estimated')
  })
})

describe('parseTags / parseMinorUnits', () => {
  it('splits semicolon tags', () => {
    expect(parseTags('wildlife;family;outdoors')).toEqual(['wildlife', 'family', 'outdoors'])
  })

  it('parses minor units and blanks', () => {
    expect(parseMinorUnits('2835')).toBe(2835)
    expect(parseMinorUnits('')).toBeNull()
  })
})

describe('hasSourcedDates', () => {
  it('accepts confirmed and ticket-seller reported', () => {
    expect(hasSourcedDates('confirmed')).toBe(true)
    expect(hasSourcedDates('reported by ticket seller')).toBe(true)
    expect(hasSourcedDates('check dates')).toBe(false)
    expect(hasSourcedDates('Not date-specific; check hours')).toBe(false)
  })
})

describe('mapCatalogueRow', () => {
  it('maps priced place as estimated draft with tags', () => {
    const result = mapCatalogueRow(row())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.status).toBe('draft')
    expect(result.mapped.origin_source).toBe('catalogue_import')
    expect(result.mapped.price_status).toBe('estimated')
    expect(result.mapped.adult_ticket_pence).toBe(2835)
    expect(result.mapped.child_ticket_pence).toBe(1665)
    expect(result.mapped.currency).toBe('GBP')
    expect(result.mapped.tags).toEqual(['heritage', 'family', 'cars'])
    expect(result.mapped.occurrence).toBeNull()
    expect(result.mapped.media_candidate?.image_search_url).toContain('commons.wikimedia')
    expect(result.mapped.licensed_media).toBeNull()
  })

  it('treats blank prices as unknown, never free', () => {
    const result = mapCatalogueRow(
      row({
        adult_ticket_minor: '',
        child_ticket_minor: '',
        price_status: 'Unknown',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.price_status).toBe('unknown')
    expect(result.mapped.adult_ticket_pence).toBeNull()
    expect(result.mapped.child_ticket_pence).toBeNull()
  })

  it('maps free admission with zero tickets', () => {
    const result = mapCatalogueRow(
      row({
        slug: 'natural-history-museum',
        name: 'Natural History Museum',
        adult_ticket_minor: '',
        child_ticket_minor: '',
        price_status: 'Free general admission',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.price_status).toBe('free')
    expect(result.mapped.adult_ticket_pence).toBe(0)
    expect(result.mapped.child_ticket_pence).toBe(0)
  })

  it('creates occurrence only for sourced fixed dates', () => {
    const result = mapCatalogueRow(
      row({
        slug: 'glastonbury-festival',
        name: 'Glastonbury Festival',
        category: 'festival',
        experience_type: 'event',
        schedule_type: 'fixed',
        start_date: '2027-06-23',
        end_date: '2027-06-27',
        date_status: 'confirmed',
        adult_ticket_minor: '',
        child_ticket_minor: '',
        price_status: 'Unknown',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.occurrence?.start_date).toBe('2027-06-23')
    expect(result.mapped.occurrence?.end_date).toBe('2027-06-27')
    expect(result.mapped.start_date).toBe('2027-06-23')
  })

  it('does not invent occurrence for check dates', () => {
    const result = mapCatalogueRow(
      row({
        category: 'festival',
        experience_type: 'event',
        schedule_type: 'recurring',
        start_date: '',
        end_date: '',
        date_status: 'check dates',
        adult_ticket_minor: '',
        child_ticket_minor: '',
        price_status: 'Unknown',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.occurrence).toBeNull()
    expect(result.mapped.start_date).toBeNull()
    expect(result.mapped.recurrence_note).toBe('check dates')
  })

  it('preserves EUR currency', () => {
    const result = mapCatalogueRow(
      row({
        slug: 'sagrada-familia',
        name: 'Sagrada Família',
        currency: 'EUR',
        adult_ticket_minor: '2600',
        child_ticket_minor: '',
        price_status: 'Published from rate',
        country: 'Spain',
        country_code: 'ES',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.currency).toBe('EUR')
    expect(result.mapped.adult_ticket_pence).toBe(2600)
  })

  it('maps accommodation stay rows as places_to_stay without admission tickets', () => {
    const result = mapCatalogueRow(
      row({
        slug: 'chewton-glen',
        name: 'Chewton Glen',
        category: 'weekend_break',
        experience_type: 'stay',
        adult_ticket_minor: '9999',
        child_ticket_minor: '5000',
        stay_per_night_minor: '',
        price_status: 'Unknown',
        price_note: 'Date-specific room or unit rate required; do not use admission fields.',
        default_nights: '2',
        accommodation_type: 'Hotel / distinctive stay',
        rate_basis: 'Room/unit per night; confirm occupancy and tax',
        booking_checks: 'Check dates, occupancy, child policy',
        image_permission_status: 'Not obtained; request hotel press assets or verify licence',
        source_verification: 'Property supported by retrieved source; verify booking terms',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.category).toBe('places_to_stay')
    expect(result.mapped.experience_type).toBe('stay')
    expect(result.mapped.adult_ticket_pence).toBeNull()
    expect(result.mapped.child_ticket_pence).toBeNull()
    expect(result.mapped.stay_per_night_pence).toBeNull()
    expect(result.mapped.price_status).toBe('unknown')
    expect(result.mapped.default_nights).toBe(2)
    expect(result.mapped.accommodation_type).toBe('Hotel / distinctive stay')
    expect(result.mapped.booking_checks).toContain('occupancy')
    expect(result.mapped.occurrence).toBeNull()
  })

  it('maps verified stay rates onto stay_per_night_pence only', () => {
    const result = mapCatalogueRow(
      row({
        slug: 'lime-wood',
        name: 'Lime Wood',
        category: 'places_to_stay',
        experience_type: 'stay',
        adult_ticket_minor: '',
        child_ticket_minor: '',
        stay_per_night_minor: '45000',
        price_status: 'Published from rate',
        rate_source_url: 'https://www.limewoodhotel.co.uk/',
        rate_checked_on: '2026-12-15',
        default_nights: '2',
      })
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.mapped.stay_per_night_pence).toBe(45000)
    expect(result.mapped.adult_ticket_pence).toBeNull()
    expect(result.mapped.price_status).toBe('estimated')
    expect(result.mapped.price_source_url).toContain('limewood')
  })
})

describe('parseCatalogueCsv', () => {
  it('parses header and quoted fields', () => {
    const csv = `slug,name,category,experience_type,region,city,country,country_code,summary,description,tags,suggested_duration,schedule_type,start_date,end_date,date_status,official_url_candidate,booking_or_price_source,currency,adult_ticket_minor,child_ticket_minor,age_free_under,age_adult_from,price_status,price_note,price_checked_on,date_source_url,parking_minor,default_nights,other_costs_to_check,image_search_url,image_alt_text,image_url,photographer_name,license_type,license_url,media_status,review_status
marwell-zoo,Marwell Zoo,attraction,place,Hampshire,Colden Common,United Kingdom,GB,Short,"Longer, with comma",wildlife;family,4–6 hours,permanent,,,Not date-specific,https://www.marwell.org.uk/,,GBP,,,,,Unknown,Check prices.,,,,,,,,,Candidate,draft
`
    const rows = parseCatalogueCsv(csv)
    expect(rows).toHaveLength(1)
    expect(rows[0].slug).toBe('marwell-zoo')
    expect(rows[0].description).toBe('Longer, with comma')
    const mapped = mapCatalogueRow(rows[0])
    expect(mapped.ok).toBe(true)
  })
})

describe('namesLikelyDuplicate', () => {
  it('matches identical and contained long names', () => {
    expect(namesLikelyDuplicate('Beaulieu National Motor Museum', 'Beaulieu National Motor Museum')).toBe(
      true
    )
    expect(namesLikelyDuplicate('Longleat', 'Longleat Safari Park')).toBe(false)
    expect(namesLikelyDuplicate('Natural History Museum', 'Natural History Museum London')).toBe(true)
  })
})
