import type { ExperienceCategory } from '@/lib/discover/types'
import type { TransportMode } from '@/lib/costing/types'

export type ExperienceMatchStatus = 'unmatched' | 'linked' | 'candidate_suggested' | 'user_unlinked'

export interface SavedItem {
  id: string
  user_id: string
  url: string
  platform: string
  title: string | null
  description: string | null
  thumbnail_url: string | null
  screenshot_url: string | null
  location_country: string | null
  location_city: string | null
  place_name: string | null
  place_id: string | null
  latitude: number | null
  longitude: number | null
  formatted_address: string | null
  category: string | null
  status?: string | null // deprecated - kept for DB compatibility
  liked?: boolean
  visited?: boolean
  planned?: boolean
  /** Optional kind. Categories stay as they are. */
  experience_kind?: string | null
  official_url?: string | null
  venue_name?: string | null
  location_confirmed?: boolean | null
  pricing_notes?: string | null
  /** fixed | recurring | permanent. Needs migration 064. */
  schedule_type?: 'fixed' | 'recurring' | 'permanent' | null
  event_start_date?: string | null
  event_end_date?: string | null
  recurrence_note?: string | null
  /** Optional link to public canonical experience directory. Needs migration 065. */
  experience_id?: string | null
  experience_occurrence_id?: string | null
  experience_match_status?: ExperienceMatchStatus | null
  notes: string | null
  planned_date: string | null
  itinerary_id: string | null
  trip_position: number | null
  /** resolved | needs_review | unknown */
  location_status?: 'resolved' | 'needs_review' | 'unknown' | null
  /** Starter example seeded on signup; excluded from activation metrics */
  is_example?: boolean
  created_at: string
  updated_at: string
}

export type LocationStatus = 'resolved' | 'needs_review' | 'unknown'

export const CATEGORIES = ['Food', 'Stay', 'Nature', 'Activity', 'City', 'Beach', 'Other'] as const

export type Category = typeof CATEGORIES[number]

export type BoardDirectoryStatus = 'unlisted' | 'pending_review' | 'approved' | 'rejected'

export interface Itinerary {
  id: string
  user_id: string
  name: string
  start_date: string | null
  end_date: string | null
  cover_image_url?: string | null
  notes?: string | null
  /** Shown on shareable boards; separate from private notes */
  public_description?: string | null
  published_at?: string | null
  public_slug?: string | null
  /** Moderated public collections directory status; unlisted boards still work by direct link */
  directory_status?: BoardDirectoryStatus | null
  directory_submitted_at?: string | null
  directory_reviewed_at?: string | null
  directory_moderation_note?: string | null
  directory_featured?: boolean | null
  /** Starter example seeded on signup; excluded from activation metrics */
  is_example?: boolean
  /** When true, active share links may show trip cost totals (place figures only). */
  share_costs_visible?: boolean
  created_at: string
}

export interface ItineraryShare {
  id: string
  itinerary_id: string
  share_token: string
  share_type?: 'link_view' | 'copy' | 'collaborate'
  created_at: string
  revoked_at: string | null
}

/** Collaborator on an itinerary (owner is in itineraries.user_id). */
export interface ItineraryCollaborator {
  id: string
  itinerary_id: string
  user_id: string | null
  invited_email: string | null
  invited_at: string
  joined_at: string | null
  invited_by: string
  role: 'owner' | 'collaborator'
}

/** Public editorial Travel Guide (acquisition content — not a user Travel Board). */
export type TravelGuideStatus = 'draft' | 'published' | 'archived'

export interface TravelGuide {
  id: string
  title: string
  slug: string
  excerpt: string | null
  introduction: string | null
  destination_name: string | null
  city: string | null
  region: string | null
  country: string | null
  cover_image_url: string | null
  seo_title: string | null
  seo_description: string | null
  status: TravelGuideStatus
  featured: boolean
  author_name: string
  published_at: string | null
  created_at: string
  updated_at: string
}

/** Place row on a public Travel Guide (editorial — not a private saved_item). */
export interface TravelGuidePlace {
  id: string
  guide_id: string
  experience_id?: string | null
  /** Resolved at read time when experience_id points to a published canonical experience. */
  experience_slug?: string | null
  name: string
  description: string | null
  section: string | null
  display_order: number
  latitude: number | null
  longitude: number | null
  formatted_address: string | null
  location_city: string | null
  location_country: string | null
  place_id: string | null
  source_url: string | null
  source_platform: string | null
  /** Original TikTok / Instagram / YouTube URL when available (link out — do not rehost). */
  video_url: string | null
  image_url: string | null
  created_at: string
  updated_at: string
}

/** Canonical public Experience Directory types (migration 065). */
export type ExperienceType =
  | 'place'
  | 'venue'
  | 'event'
  | 'series'
  | 'stay'
  | 'activity'
  | 'destination'

export type ExperienceStatus = 'draft' | 'pending_review' | 'published' | 'archived'

export type ExperienceScheduleType = 'permanent' | 'fixed' | 'recurring'

export type ExperiencePriceStatus = 'free' | 'exact' | 'estimated' | 'unknown'

export type ExperiencePriceSourceType =
  | 'editorial'
  | 'official_site'
  | 'community_verified'
  | 'provider'

export type ExperienceOriginSource =
  | 'editorial'
  | 'catalogue_seed'
  | 'community'
  | 'provider'
  | 'catalogue_import'

export type ExperienceMediaLicense =
  | 'fibi_owned'
  | 'public_domain'
  | 'cc0'
  | 'cc_by'
  | 'cc_by_sa'
  | 'editorial_permission'
  | 'official_press'

export interface Experience {
  id: string
  slug: string
  venue_experience_id: string | null
  name: string
  summary: string | null
  description: string | null
  category: ExperienceCategory
  experience_type: ExperienceType
  featured: boolean
  where_label: string | null
  venue_name: string | null
  formatted_address: string | null
  city: string | null
  region: string | null
  country: string
  country_code: string | null
  latitude: number | null
  longitude: number | null
  road_estimate_reliable: boolean
  google_place_id: string | null
  schedule_type: 'permanent' | 'fixed' | 'recurring'
  start_date: string | null
  end_date: string | null
  recurrence_note: string | null
  recurring_months: number[]
  default_nights: number
  supported_transport: TransportMode[]
  official_url: string | null
  normalized_official_url: string | null
  booking_url: string | null
  currency: string
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  age_free_under: number | null
  age_adult_from: number | null
  parking_pence: number | null
  food_per_person_day_pence: number | null
  stay_per_night_pence: number | null
  extra_spend_pence: number | null
  extra_unknown: string[]
  price_note: string | null
  price_status: ExperiencePriceStatus
  price_source: ExperiencePriceSourceType | null
  price_source_url: string | null
  price_verified_at: string | null
  status: ExperienceStatus
  origin_source: ExperienceOriginSource
  source_attribution: string | null
  has_affiliate_link: boolean
  affiliate_disclosure_label: string | null
  tags: string[]
  suggested_duration: string | null
  seo_title: string | null
  seo_description: string | null
  image_search_url: string | null
  image_alt_candidate: string | null
  /** Property type label, e.g. Hotel / distinctive stay. */
  accommodation_type: string | null
  facilities: string[]
  family_friendly: boolean | null
  adults_only: boolean | null
  pets_allowed: boolean | null
  max_occupancy: number | null
  min_nights: number | null
  seasonal_availability: string | null
  breakfast_included: boolean | null
  breakfast_note: string | null
  additional_fees: string[]
  accessibility_note: string | null
  rate_basis: string | null
  rate_source_url: string | null
  rate_checked_on: string | null
  source_verification: string | null
  image_permission_status: string | null
  booking_checks: string | null
  official_url_checked_at: string | null
  official_url_check_status: 'ok' | 'unreachable' | 'blocked' | 'invalid' | null
  official_url_check_http_status: number | null
  official_url_override: boolean
  dates_verified_at: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export type ExperienceOccurrenceStatus =
  | 'scheduled'
  | 'cancelled'
  | 'postponed'
  | 'sold_out'
  | 'past'

export interface ExperienceOccurrence {
  id: string
  experience_id: string
  venue_experience_id: string | null
  occurrence_key: string | null
  label: string | null
  starts_at: string | null
  start_date: string
  end_date: string | null
  official_url: string | null
  booking_url: string | null
  status: ExperienceOccurrenceStatus
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  currency: string
  price_verified_at: string | null
  created_at: string
  updated_at: string
}

export type ExternalIdProvider =
  | 'google_places'
  | 'ticketmaster'
  | 'skiddle'
  | 'wikidata'
  | 'osm'
  | 'editorial_catalogue'
  | 'other'

export interface ExperienceExternalId {
  id: string
  experience_id: string
  occurrence_id: string | null
  provider: ExternalIdProvider
  external_id: string
  external_url: string | null
  created_at: string
}

export interface ExperienceMedia {
  id: string
  experience_id: string
  display_order: number
  image_url: string
  storage_path: string | null
  alt_text: string | null
  photographer_name: string | null
  source_name: string | null
  source_url: string | null
  license_type: ExperienceMediaLicense
  license_url: string | null
  attribution_text: string | null
  altered_note: string | null
  created_at: string
  updated_at: string
}

export type ExperienceMediaCandidateStatus =
  | 'candidate'
  | 'needs_licence'
  | 'rejected'
  | 'promoted'

export interface ExperienceMediaCandidate {
  id: string
  experience_id: string
  image_search_url: string | null
  image_alt_text: string | null
  image_url: string | null
  photographer_name: string | null
  license_type: string | null
  license_url: string | null
  media_status: ExperienceMediaCandidateStatus
  notes: string | null
  created_at: string
  updated_at: string
}

export type ContentStudioChannel = 'email' | 'instagram' | 'pinterest' | 'seo_guide'
export type ContentStudioArtifactStatus = 'draft' | 'ready'

export interface ContentStudioArtifact {
  id: string
  experience_id: string | null
  channel: ContentStudioChannel
  title: string | null
  body_json: Record<string, unknown>
  status: ContentStudioArtifactStatus
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ExperiencePriceSource {
  id: string
  experience_id: string
  occurrence_id: string | null
  source_type: ExperiencePriceSourceType
  source_url: string | null
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  parking_pence: number | null
  stay_per_night_pence: number | null
  currency: string
  verified_at: string
  verified_by: string | null
  notes: string | null
  created_at: string
}

export interface ExperienceAffiliateLink {
  id: string
  experience_id: string
  occurrence_id: string | null
  partner_name: string
  destination_url: string
  tracking_param_template: string | null
  disclosure_text: string | null
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ExperienceSubmissionKind = 'new_experience' | 'new_occurrence' | 'correction'
export type ExperienceSubmissionStatus =
  | 'pending'
  | 'needs_changes'
  | 'approved'
  | 'rejected'
  | 'duplicate'

export interface ExperienceSubmission {
  id: string
  /** Null once the contributor's account has been deleted (suggestion kept, anonymised). */
  submitted_by: string | null
  show_credit: boolean
  credit_display_name: string | null
  submission_kind: ExperienceSubmissionKind
  target_experience_id: string | null
  venue_experience_id: string | null
  name: string
  summary: string | null
  description: string | null
  category: string
  experience_type: ExperienceType
  where_label: string | null
  venue_name: string | null
  formatted_address: string | null
  city: string | null
  country: string
  latitude: number | null
  longitude: number | null
  google_place_id: string | null
  official_url: string | null
  normalized_official_url: string | null
  booking_url: string | null
  schedule_type: ExperienceScheduleType
  start_date: string | null
  end_date: string | null
  recurrence_note: string | null
  adult_ticket_pence: number | null
  child_ticket_pence: number | null
  parking_pence: number | null
  price_note: string | null
  verification_source_url: string | null
  status: ExperienceSubmissionStatus
  duplicate_of_experience_id: string | null
  moderator_notes: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  published_experience_id: string | null
  /** Admin-only guest email. Never returned on public APIs. */
  submitter_email?: string | null
  /** Admin-only pasted source link. Never copied onto public experiences. */
  source_url?: string | null
  submitted_as_guest?: boolean
  created_at: string
  updated_at: string
}

export type ExperienceReportTargetType = 'experience' | 'board'
export type ExperienceReportReason =
  | 'outdated_price'
  | 'closed_or_cancelled'
  | 'wrong_location'
  | 'duplicate'
  | 'licensing_or_attribution'
  | 'inappropriate'
  | 'other'
export type ExperienceReportStatus = 'open' | 'resolved' | 'dismissed'

export interface ExperienceReport {
  id: string
  reporter_id: string
  target_type: ExperienceReportTargetType
  target_id: string
  reason: ExperienceReportReason
  details: string | null
  suggested_source_url: string | null
  status: ExperienceReportStatus
  moderator_notes: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
  updated_at: string
}

export type MatchCandidateStatus =
  | 'pending'
  | 'confirmed_same'
  | 'linked_event_at_venue'
  | 'distinct_keep_both'
  | 'dismissed'

export interface ExperienceMatchCandidate {
  id: string
  source_type: 'experience' | 'submission' | 'admin_import'
  source_experience_id: string | null
  submission_id: string | null
  candidate_experience_id: string
  candidate_occurrence_id: string | null
  confidence_score: number
  suggested_relation: 'duplicate' | 'event_at_venue' | 'occurrence_of_experience' | 'uncertain'
  match_reasons: string[]
  status: MatchCandidateStatus
  reviewed_by: string | null
  reviewed_at: string | null
  resolution_notes: string | null
  created_at: string
  updated_at: string
}

export interface ApprovedDirectoryBoard {
  id: string
  name: string
  public_description: string | null
  cover_image_url: string | null
  published_at: string
  public_slug: string
  author_name: string
  place_count: number
  directory_featured: boolean
  primary_city: string | null
}

