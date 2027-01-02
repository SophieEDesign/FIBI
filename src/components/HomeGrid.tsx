'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SavedItem, CATEGORIES, Itinerary } from '@/types/database'
import { cleanDisplayText, displayCaption, displayExperienceTitle, getHostname } from '@/lib/utils'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import EmbedPreview from '@/components/EmbedPreview'
import LibraryMapPreview from '@/components/LibraryMapPreview'
import SavedPlaceCard from '@/components/SavedPlaceCard'
import TripBoardCard from '@/components/TripBoardCard'
import { TRIP_COVER_GRADIENT, tripCoverUrl, tripPlaces } from '@/lib/trip-board-meta'
import { useBrandTripCovers } from '@/lib/use-brand-trip-covers'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import { formatCategoryLabel, withUsedCategories } from '@/lib/category-labels'
import type { ShareePerson } from '@/components/ShareeAvatars'
import { Button } from '@/components/ui/Button'
import FirstRunCard from '@/components/FirstRunCard'
import InstallNudge from '@/components/InstallNudge'
import { useIsIos } from '@/lib/useIsIos'
import {
  applyCostFilters,
  filtersActive,
  NO_COST_FILTERS,
  priceSavedItem,
  type BudgetBucket,
  type SavedCostFilters,
  type SavedItemPrice,
} from '@/lib/costing/saved-filter'
import type { StoredScenarioLike } from '@/lib/costing/saved-item'
import { poundsToPence } from '@/lib/costing/currency'
import type { TravelProfile } from '@/lib/travel-profile'
import { plannedDateWhenAddedToTrip } from '@/lib/trip-event-dates'
import { syncPlanDatesFromEvents } from '@/lib/sync-plan-event-dates'

const LIBRARY_GROUP_BY_KEY = 'fibi-library-group-by'

type GroupByOption = 'none' | 'city' | 'liked' | 'planned'

function readStoredGroupBy(): GroupByOption {
  if (typeof window === 'undefined') return 'city'
  const stored = localStorage.getItem(LIBRARY_GROUP_BY_KEY)
  if (stored === 'none' || stored === 'city' || stored === 'liked' || stored === 'planned') {
    return stored
  }
  return 'city'
}

interface HomeGridProps {
  user: any
  confirmed?: boolean
}

export default function HomeGrid({ user, confirmed }: HomeGridProps) {
  const isIos = useIsIos()
  const [items, setItems] = useState<SavedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ categories: [] as string[] })
  const [showConfirmedMessage, setShowConfirmedMessage] = useState(confirmed || false)
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null)
  const [showFirstPlaceFeedback, setShowFirstPlaceFeedback] = useState(false)
  const [showFilterModal, setShowFilterModal] = useState(false)
  const searchParams = useSearchParams()
  const router = useRouter()
  const [userCustomCategories, setUserCustomCategories] = useState<string[]>([])
  const [itineraries, setItineraries] = useState<Itinerary[]>([])
  const { brandCovers } = useBrandTripCovers(itineraries)
  const [collaboratorsByItinerary, setCollaboratorsByItinerary] = useState<Record<string, ShareePerson[]>>({})
  const [showCalendarModal, setShowCalendarModal] = useState(false)
  const [selectedItemForCalendar, setSelectedItemForCalendar] = useState<SavedItem | null>(null)
  const [selectedItineraryId, setSelectedItineraryId] = useState<string | null>(null)
  const [savingCalendar, setSavingCalendar] = useState(false)
  const [failedScreenshotIds, setFailedScreenshotIds] = useState<Set<string>>(new Set())
  const [resendLoading, setResendLoading] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [sortOrder, setSortOrder] = useState<'default' | 'liked' | 'planned'>('default')
  const [groupBy, setGroupBy] = useState<GroupByOption>('city')
  const [searchQuery, setSearchQuery] = useState('')
  const [libraryTab, setLibraryTab] = useState<'places' | 'map' | 'boards'>('places')
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'visited'>('all')
  const [showShareTip, setShowShareTip] = useState(false)
  const [costFilters, setCostFilters] = useState<SavedCostFilters>(NO_COST_FILTERS)
  const [budgetText, setBudgetText] = useState('')
  const [showCostFilters, setShowCostFilters] = useState(false)
  const [showCategoryFilters, setShowCategoryFilters] = useState(false)
  const [enrichingId, setEnrichingId] = useState<string | null>(null)
  const [enrichToast, setEnrichToast] = useState<string | null>(null)
  const [travelProfile, setTravelProfile] = useState<TravelProfile | null>(null)
  const [profileChecked, setProfileChecked] = useState(false)
  const [scenarios, setScenarios] = useState<Record<string, StoredScenarioLike>>({})
  const supabase = createClient()
  const confirmError = searchParams?.get('confirm') === 'error'
  const confirmExpired = searchParams?.get('confirm') === 'expired'

  const handleResendConfirmation = async () => {
    const email = (user?.email && typeof user.email === 'string') ? user.email.trim() : ''
    if (!email) {
      setResendMessage('Email not available. Try the live site (fibi.world) or sign out and back in.')
      return
    }
    setResendLoading(true)
    setResendMessage(null)
    try {
      const res = await fetch('/api/auth/resend-confirm-email', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        // 401 on preview = Vercel Deployment Protection blocked the request
        if (res.status === 401) {
          throw new Error(
            "Request was blocked. If you're on a preview or staging link, try the live site (fibi.world) to resend, or check your original signup email for the confirm link."
          )
        }
        // Show server error (RESEND_API_KEY, Invalid `to`, config, etc.)
        throw new Error(typeof data?.error === 'string' ? data.error : `Failed to send (${res.status})`)
      }
      setResendMessage('Check your inbox for the link.')
      // Refetch so banner hides if server synced profile (already confirmed in Supabase)
      loadEmailVerified()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong. Try again or check your email.'
      setResendMessage(msg)
    } finally {
      setResendLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      loadItems()
      loadUserCustomOptions()
      loadItineraries()
      loadEmailVerified()
      loadCostData()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  // Travel profile and saved estimates, used for the price on each card and the budget filters.
  // Both are optional. Without them cards say "Estimate my visit" and nothing is guessed.
  const loadCostData = async () => {
    try {
      const response = await fetch('/api/travel-profile')
      if (response.ok) setTravelProfile(((await response.json()).profile as TravelProfile | null) ?? null)
    } catch {
      setTravelProfile(null)
    }
    setProfileChecked(true)
    try {
      const { data, error } = await supabase
        .from('cost_scenarios')
        .select('saved_item_id, inputs, created_at')
        .not('saved_item_id', 'is', null)
        .order('created_at', { ascending: false })
      if (error || !data) return
      const latest: Record<string, StoredScenarioLike> = {}
      for (const row of data) {
        if (row.saved_item_id && !latest[row.saved_item_id]) latest[row.saved_item_id] = { inputs: row.inputs }
      }
      setScenarios(latest)
    } catch {
      // Saved estimates need the costing migration. Without it everything starts from the profile.
    }
  }

  const loadEmailVerified = async () => {
    if (!user?.id) return
    try {
      const { data } = await supabase
        .from('profiles')
        .select('email_verified_at')
        .eq('id', user.id)
        .single()
      setEmailVerified(data?.email_verified_at != null)
    } catch {
      setEmailVerified(null)
    }
  }

  // When user just confirmed email, refresh verified state
  useEffect(() => {
    if (confirmed && user) {
      setEmailVerified(true)
      loadEmailVerified()
    }
  }, [confirmed, user?.id])

  useEffect(() => {
    setGroupBy(readStoredGroupBy())
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    setShowShareTip(localStorage.getItem('fibi-share-tip-dismissed') !== 'true')
  }, [])

  const dismissShareTip = () => {
    setShowShareTip(false)
    if (typeof window !== 'undefined') localStorage.setItem('fibi-share-tip-dismissed', 'true')
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LIBRARY_GROUP_BY_KEY, groupBy)
    }
  }, [groupBy])

  // Nothing saved yet: send people to Discover once per session, so there is
  // something to look at. Skipped for email confirmation and first-place flows.
  useEffect(() => {
    if (loading || items.length > 0 || typeof window === 'undefined') return
    if (confirmed || searchParams?.get('firstPlace') || searchParams?.get('confirm')) return
    if (sessionStorage.getItem('fibi-discover-landed')) return
    sessionStorage.setItem('fibi-discover-landed', '1')
    router.replace('/discover')
  }, [loading, items.length, confirmed, searchParams, router])

  // Show "Nice start." when returning after adding first place
  useEffect(() => {
    const fromStorage = typeof window !== 'undefined' && sessionStorage.getItem('firstPlaceAdded')
    const fromQuery = searchParams?.get('firstPlace') === '1'
    if (fromStorage || fromQuery) {
      setShowFirstPlaceFeedback(true)
      if (typeof window !== 'undefined') sessionStorage.removeItem('firstPlaceAdded')
      if (fromQuery && typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/app')
      }
      const t = setTimeout(() => setShowFirstPlaceFeedback(false), 3000)
      return () => clearTimeout(t)
    }
  }, [searchParams])

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        if (session?.user) {
          loadItems()
        }
      }
    })
    return () => subscription.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadItems = async () => {
    if (!user) return

    try {
      const { data, error } = await supabase
        .from('saved_items')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error loading items:', error)
        setItems([])
      } else {
        setItems(data || [])
      }
    } catch (error) {
      console.error('Error loading items:', error)
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  // Load user's custom categories
  const loadUserCustomOptions = async () => {
    if (!user) return

    try {
      const { data: categories, error: catError } = await supabase
        .from('user_custom_options')
        .select('value')
        .eq('user_id', user.id)
        .eq('type', 'category')
        .order('created_at', { ascending: false })

      if (catError) console.error('Error loading custom categories:', catError)
      if (categories) {
        setUserCustomCategories(categories.map(c => c.value))
      }
    } catch (err) {
      console.error('Error loading custom options:', err)
    }
  }

  const loadCollaboratorsForItineraries = async (itineraryIds: string[]) => {
    if (!user || itineraryIds.length === 0) {
      setCollaboratorsByItinerary({})
      return
    }
    try {
      const { data: rows, error } = await supabase
        .from('itinerary_collaborators')
        .select('itinerary_id, user_id, invited_email')
        .in('itinerary_id', itineraryIds)

      if (error || !rows?.length) {
        setCollaboratorsByItinerary({})
        return
      }
      const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean) as string[])]
      const nameByUserId = new Map<string, string | null>()
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds)
        for (const p of profiles || []) nameByUserId.set(p.id, p.full_name)
      }
      const next: Record<string, ShareePerson[]> = {}
      for (const row of rows) {
        const list = next[row.itinerary_id] ?? (next[row.itinerary_id] = [])
        list.push({
          user_id: row.user_id,
          invited_email: row.invited_email,
          full_name: row.user_id ? (nameByUserId.get(row.user_id) ?? null) : null,
        })
      }
      setCollaboratorsByItinerary(next)
    } catch (err) {
      console.error('Error loading trip collaborators:', err)
      setCollaboratorsByItinerary({})
    }
  }

  // Load itineraries
  const loadItineraries = async () => {
    if (!user) return

    try {
      const { data, error } = await supabase
        .from('itineraries')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error loading itineraries:', error)
        setItineraries([])
        setCollaboratorsByItinerary({})
      } else {
        const list = data || []
        setItineraries(list)
        await loadCollaboratorsForItineraries(list.map((t) => t.id))
      }
    } catch (error) {
      console.error('Error loading itineraries:', error)
      setItineraries([])
      setCollaboratorsByItinerary({})
    }
  }

  // Parse categories/statuses from item (supports both single string and array)
  const parseItemField = (field: string | null): string[] => {
    if (!field) return []
    if (Array.isArray(field)) return field
    try {
      const parsed = JSON.parse(field)
      if (Array.isArray(parsed)) return parsed
    } catch {}
    return [field]
  }

  // Calculate usage counts and sort options by popularity
  const { categoryCounts, sortedCategories, sortedUserCustomCategories } = useMemo(() => {
    const categoryCounts: Record<string, number> = {}

    items.forEach((item) => {
      parseItemField(item.category).forEach((cat) => {
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1
      })
    })

    const sortByPopularity = (arr: string[], counts: Record<string, number>) =>
      [...arr].sort((a, b) => {
        const diff = (counts[b] || 0) - (counts[a] || 0)
        return diff !== 0 ? diff : a.localeCompare(b)
      })

    return {
      categoryCounts,
      sortedCategories: sortByPopularity([...CATEGORIES], categoryCounts),
      sortedUserCustomCategories: sortByPopularity(
        withUsedCategories(userCustomCategories, Object.keys(categoryCounts), CATEGORIES),
        categoryCounts
      ),
    }
  }, [items, userCustomCategories])

  // Filter items based on selected filters + search
  const baseFilteredItems = useMemo(() => {
    let list = items
    if (filters.categories.length > 0) {
      list = list.filter((item) => {
        const itemCategories = parseItemField(item.category)
        return filters.categories.some((cat) => itemCategories.includes(cat))
      })
    }
    if (statusFilter === 'visited') {
      list = list.filter((item) => item.visited)
    } else if (statusFilter === 'todo') {
      list = list.filter((item) => !item.visited)
    }
    const q = searchQuery.trim().toLowerCase()
    if (q) {
      list = list.filter((item) => {
        const hay = [
          item.title,
          item.place_name,
          item.location_city,
          item.location_country,
          item.formatted_address,
          item.notes,
          item.description,
          item.url,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })
    }
    return list
  }, [items, filters, searchQuery, statusFilter])

  const prices = useMemo(() => {
    const map = new Map<string, SavedItemPrice>()
    for (const item of items) {
      map.set(
        item.id,
        priceSavedItem(item, travelProfile, scenarios[item.id] ?? null, costFilters.budgetPence)
      )
    }
    return map
  }, [items, travelProfile, scenarios, costFilters.budgetPence])

  const costOutcome = useMemo(
    () => applyCostFilters(baseFilteredItems, (item) => prices.get(item.id)!, costFilters),
    [baseFilteredItems, prices, costFilters]
  )
  const filteredItems = costOutcome.items

  // Order items: sort by liked/planned when grouping that way
  const orderedItems = useMemo(() => {
    let list = [...filteredItems]
    if (groupBy === 'liked') {
      const liked = list.filter((i) => i.liked)
      const rest = list.filter((i) => !i.liked)
      list = [...liked, ...rest]
    } else if (groupBy === 'planned') {
      const planned = list.filter((i) => i.planned)
      const rest = list.filter((i) => !i.planned)
      list = [...planned, ...rest]
    }
    if (sortOrder === 'liked') {
      const liked = list.filter((i) => i.liked)
      const rest = list.filter((i) => !i.liked)
      list = [...liked, ...rest]
    } else if (sortOrder === 'planned') {
      const planned = list.filter((i) => i.planned)
      const rest = list.filter((i) => !i.planned)
      list = [...planned, ...rest]
    }
    return list
  }, [filteredItems, sortOrder, groupBy])

  const placeGroups = useMemo(() => {
    const needsLocation: SavedItem[] = []

    if (groupBy === 'city') {
      const map = new Map<string, SavedItem[]>()
      for (const item of orderedItems) {
        const status =
          item.location_status ||
          (item.latitude != null && item.longitude != null
            ? 'resolved'
            : item.place_name || item.location_city
              ? 'needs_review'
              : 'unknown')
        if (status !== 'resolved') {
          needsLocation.push(item)
          continue
        }
        const city = item.location_city?.trim()
        const key = city || item.location_country?.trim() || 'Somewhere'
        if (!map.has(key)) map.set(key, [])
        map.get(key)!.push(item)
      }
      const groups = Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, groupItems]) => ({ key, label: key, items: groupItems }))
      return { groups, needsLocation }
    }

    return {
      groups: [{ key: 'all', label: null as string | null, items: orderedItems }],
      needsLocation,
    }
  }, [orderedItems, groupBy])

  const retentionChips = useMemo(() => {
    const chips: string[] = []
    if (items.length === 0) return chips
    const byCity = new Map<string, number>()
    let needsLocation = 0
    for (const item of items) {
      const status =
        item.location_status ||
        (item.latitude != null && item.longitude != null ? 'resolved' : 'unknown')
      if (status !== 'resolved') needsLocation += 1
      const city = item.location_city?.trim()
      if (city) byCity.set(city, (byCity.get(city) || 0) + 1)
    }
    const topCity = [...byCity.entries()].sort((a, b) => b[1] - a[1])[0]
    if (topCity) chips.push(`${topCity[1]} place${topCity[1] === 1 ? '' : 's'} in ${topCity[0]}`)
    if (needsLocation > 0) {
      chips.push(
        `${needsLocation} still need${needsLocation === 1 ? 's' : ''} a location`
      )
    }
    if (itineraries.length > 0) {
      chips.push(
        `${itineraries.length} travel board${itineraries.length === 1 ? '' : 's'}`
      )
    }
    return chips.slice(0, 3)
  }, [items, itineraries])

  const activeFiltersCount = filters.categories.length

  const toggleFilter = (category: string) => {
    setFilters(prev => ({
      ...prev,
      categories: prev.categories.includes(category)
        ? prev.categories.filter(v => v !== category)
        : [...prev.categories, category]
    }))
  }

  const clearFilters = () => {
    setFilters({ categories: [] })
    setCostFilters(NO_COST_FILTERS)
    setBudgetText('')
    setStatusFilter('all')
  }

  // Toggle liked or planned on an item
  const handleToggleIcon = async (item: SavedItem, field: 'liked' | 'planned') => {
    const newVal = !(item[field] ?? false)
    try {
      const { error } = await supabase
        .from('saved_items')
        .update({ [field]: newVal })
        .eq('id', item.id)

      if (error) throw error
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, [field]: newVal } : i))
      )
    } catch (err) {
      console.error('Error toggling', field, err)
    }
  }

  // Handle item click - show Add to Trip modal
  const handleItemClick = (e: React.MouseEvent, item: SavedItem) => {
    e.preventDefault()
    setSelectedItemForCalendar(item)
    setSelectedItineraryId(item.itinerary_id || null)
    setShowCalendarModal(true)
  }

  // Handle saving trip assignment (no per-place dates)
  const handleSaveCalendar = async () => {
    if (!selectedItemForCalendar) return

    setSavingCalendar(true)
    try {
      const tripChanged = selectedItineraryId !== (selectedItemForCalendar.itinerary_id || null)
      const updateData: {
        itinerary_id: string | null
        trip_position: number | null
        planned_date?: string | null
      } = {
        itinerary_id: selectedItineraryId,
        trip_position: null,
      }

      if (selectedItineraryId) {
        const { data: maxRow } = await supabase
          .from('saved_items')
          .select('trip_position')
          .eq('itinerary_id', selectedItineraryId)
          .order('trip_position', { ascending: false })
          .limit(1)
          .maybeSingle()
        updateData.trip_position = maxRow?.trip_position != null ? maxRow.trip_position + 1 : 0
      }

      // Day plans belong to a trip — clear them when leaving, or use the event date on the new trip.
      if (tripChanged) {
        updateData.planned_date = selectedItineraryId
          ? plannedDateWhenAddedToTrip(selectedItemForCalendar)
          : null
      }

      const { error } = await supabase
        .from('saved_items')
        .update(updateData)
        .eq('id', selectedItemForCalendar.id)

      if (error) throw error

      if (tripChanged && selectedItineraryId) {
        const datePatch = await syncPlanDatesFromEvents(supabase, selectedItineraryId)
        if (datePatch) {
          setItineraries((prev) =>
            prev.map((trip) => (trip.id === selectedItineraryId ? { ...trip, ...datePatch } : trip))
          )
        }
      }

      // Update local state
      setItems((prev) =>
        prev.map((item) =>
          item.id === selectedItemForCalendar.id
            ? {
                ...item,
                itinerary_id: selectedItineraryId,
                trip_position: updateData.trip_position,
                ...(tripChanged ? { planned_date: updateData.planned_date ?? null } : {}),
              }
            : item
        )
      )

      setShowCalendarModal(false)
      setSelectedItemForCalendar(null)
      setSelectedItineraryId(null)
    } catch (error) {
      console.error('Error saving trip assignment:', error)
      alert("That didn't work. Try again.")
    } finally {
      setSavingCalendar(false)
    }
  }

  return (
    <div className="min-h-screen bg-[color:var(--bg-subtle)]">
      <main className="mx-auto max-w-[1120px] px-5 py-6 pb-40 md:px-8 md:py-8 md:pb-16">
        <div className="mb-5 flex flex-col gap-4 md:mb-6 md:flex-row md:items-end md:justify-between">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-charcoal md:text-3xl">Your experiences</h1>
          <div className="relative md:w-80">
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--text-tertiary)]"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              viewBox="0 0 24 24"
              aria-hidden
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3-3" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search experiences, cities, notes"
              className="w-full rounded-full border border-[color:var(--border-subtle)] bg-white py-2.5 pl-10 pr-4 text-sm text-charcoal placeholder:text-[color:var(--text-tertiary)] focus:border-[color:var(--border-brand)] focus:outline-none focus:shadow-[var(--focus-ring)]"
              aria-label="Search experiences, cities, notes"
            />
          </div>
        </div>
        {showFirstPlaceFeedback && (
          <p
            className="mb-6 text-secondary font-normal animate-[fadeIn_0.4s_ease-out]"
            role="status"
            aria-live="polite"
          >
            Nice start.
          </p>
        )}
        {showConfirmedMessage && (
          <div className="mb-6 bg-green-50 text-green-700 px-4 py-3 rounded-2xl shadow-soft flex items-center justify-between">
            <span>✓ Email confirmed! You&apos;re all set.</span>
            <button
              onClick={() => setShowConfirmedMessage(false)}
              className="text-green-700 hover:text-green-900 ml-4"
            >
              ✕
            </button>
          </div>
        )}
        {emailVerified === false && !showConfirmedMessage && (
          <div className="mb-6 bg-amber-50 text-amber-800 px-4 py-3 rounded-2xl shadow-soft flex items-center justify-between flex-wrap gap-2">
            <span className="flex-1 min-w-0">
              {resendMessage ?? 'Please confirm your email address. Check your inbox for the link.'}
            </span>
            <div className="flex items-center gap-3 flex-shrink-0">
              <button
                onClick={handleResendConfirmation}
                disabled={resendLoading}
                className="text-amber-700 hover:text-amber-900 text-sm font-medium underline disabled:opacity-50"
                aria-label="Resend confirmation email"
              >
                {resendLoading ? 'Sending…' : 'Resend'}
              </button>
              <button
                onClick={() => setEmailVerified(true)}
                className="text-amber-700 hover:text-amber-900 text-sm underline"
                aria-label="Dismiss"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        {confirmError && (
          <div className="mb-6 bg-red-50 text-red-700 px-4 py-3 rounded-2xl shadow-soft">
            Something went wrong confirming your email. You can ignore this or try signing up again.
          </div>
        )}
        {confirmExpired && (
          <div className="mb-6 bg-amber-50 text-amber-800 px-4 py-3 rounded-2xl shadow-soft">
            Confirmation link expired. Check your inbox for a new one or sign up again.
          </div>
        )}

        {!loading && items.length > 0 && <InstallNudge />}

        {showShareTip && !loading && items.length > 0 && (
          <div className="mb-7 flex items-center gap-4 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 md:px-5">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-charcoal">Tip: save straight from TikTok or Instagram</p>
              <p className="mt-0.5 text-sm text-secondary">
                {isIos
                  ? 'Copy the link in TikTok or Instagram, then tap Save an experience and Paste. '
                  : 'On your phone, tap Share on any post, then FIBI. On a computer, paste a link with Save an experience. '}
                <Link href="/app/how-to" className="font-medium text-sky-700 underline underline-offset-2">
                  Watch how
                </Link>
              </p>
            </div>
            <button
              type="button"
              onClick={dismissShareTip}
              className="p-1.5 -m-1 rounded-lg text-secondary hover:text-charcoal hover:bg-gray-50"
              aria-label="Dismiss tip"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {!loading && itineraries.length > 0 && libraryTab === 'places' && (
          <section className="mb-6 md:mb-8" aria-label="Plans">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-medium uppercase tracking-wider text-secondary">Plans</h2>
              <Link href="/app/calendar" className="text-sm text-secondary hover:text-charcoal">
                See all
              </Link>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-5 md:overflow-visible">
              {itineraries.map((trip) => {
                const places = tripPlaces(trip.id, items)
                const count = places.length
                const cover = tripCoverUrl(trip, places, brandCovers)
                return (
                  <Link
                    key={trip.id}
                    href={`/app/calendar?itinerary_id=${trip.id}`}
                    className="relative h-[156px] w-[132px] shrink-0 overflow-hidden rounded-2xl bg-indigo-900 text-white shadow-soft md:h-[120px] md:w-auto"
                  >
                    {!cover && <div className={`absolute inset-0 ${TRIP_COVER_GRADIENT}`} aria-hidden />}
                    {cover && (
                      <img src={getProxiedImageUrl(cover) || cover} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                    <div className="absolute left-3 right-3 bottom-2.5">
                      <p className="text-sm font-semibold truncate">{trip.name}</p>
                      <p className="text-xs text-white/85">{count} {count === 1 ? 'experience' : 'experiences'}</p>
                    </div>
                  </Link>
                )
              })}
              <Link
                href="/app/calendar?new=1"
                className="flex h-[156px] w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[color:var(--border-default,theme(colors.gray.300))] text-sm font-medium text-secondary hover:text-charcoal md:h-[120px] md:w-auto"
              >
                Create a plan
              </Link>
            </div>
          </section>
        )}

        {/* Search + Filters */}
        {items.length > 0 && libraryTab === 'places' && (
          <div className="mb-6 space-y-3 md:mb-8">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium uppercase tracking-[0.11em] text-[color:var(--text-tertiary)]">
                Saved · {filteredItems.length}
              </p>
              <div className="flex shrink-0 gap-0.5 rounded-full bg-[color:var(--bg-inset)] p-0.5" role="group" aria-label="Status">
                {([
                  ['all', 'All'],
                  ['todo', 'To visit'],
                  ['visited', 'Visited'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStatusFilter(value)}
                    aria-pressed={statusFilter === value}
                    className={`px-3 py-1.5 text-xs font-medium rounded-[10px] transition-colors ${
                      statusFilter === value ? 'bg-white text-charcoal shadow-soft' : 'text-secondary hover:text-charcoal'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCategoryFilters((v) => !v)}
                  aria-expanded={showCategoryFilters}
                  aria-controls="category-filters"
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    showCategoryFilters || activeFiltersCount > 0
                      ? 'border-transparent bg-accent text-white'
                      : 'border-[color:var(--border-default)] bg-white text-[color:var(--text-primary)] hover:bg-[color:var(--bg-inset)]'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M6 12h12M10 20h4" />
                  </svg>
                  Filter
                  {activeFiltersCount > 0 ? ` · ${activeFiltersCount}` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCostFilters((v) => !v)}
                  aria-expanded={showCostFilters}
                  aria-controls="cost-filters"
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    showCostFilters || filtersActive(costFilters)
                      ? 'border-transparent bg-accent text-white'
                      : 'border-sky-300 bg-white text-accent hover:bg-sky-50'
                  }`}
                >
                  <span aria-hidden className="text-base leading-none">£</span>
                  {showCostFilters ? 'Hide preferences' : 'Refine my adventures'}
                  {!showCostFilters && filtersActive(costFilters) ? ' · on' : ''}
                </button>
                {profileChecked && travelProfile?.originLatitude == null && (
                  <Link href="/profile" className="text-sm text-accent hover:underline">
                    Add your starting point for personalised plans
                  </Link>
                )}
                {(activeFiltersCount > 0 || searchQuery || statusFilter !== 'all' || filtersActive(costFilters)) && (
                  <button
                    type="button"
                    onClick={() => {
                      clearFilters()
                      setSearchQuery('')
                    }}
                    className="text-sm text-secondary hover:text-charcoal"
                  >
                    Clear
                  </button>
                )}
              </div>

              {showCategoryFilters && (
                <div
                  id="category-filters"
                  className="mt-3 rounded-2xl border border-[color:var(--border-subtle)] bg-white p-4 shadow-soft"
                >
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, categories: [] }))}
                      className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                        filters.categories.length === 0
                          ? 'bg-accent text-white'
                          : 'bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100'
                      }`}
                    >
                      All
                    </button>
                    {[...sortedCategories, ...sortedUserCustomCategories]
                      .filter(
                        (category) =>
                          (categoryCounts[category] || 0) > 0 || filters.categories.includes(category)
                      )
                      .map((category) => (
                        <button
                          key={category}
                          type="button"
                          onClick={() => toggleFilter(category)}
                          className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                            filters.categories.includes(category)
                              ? 'bg-accent text-white'
                              : 'bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100'
                          }`}
                        >
                          {formatCategoryLabel(category)} {categoryCounts[category] || 0}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {showCostFilters && (
                <div
                  id="cost-filters"
                  className="mt-3 grid gap-4 rounded-2xl border border-[color:var(--border-subtle)] bg-white p-4 shadow-soft"
                >
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <label htmlFor="saved-budget" className="mb-1 block text-xs font-medium text-secondary">
                        Optional budget
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm text-secondary" aria-hidden>£</span>
                        <input
                          id="saved-budget"
                          inputMode="decimal"
                          value={budgetText}
                          placeholder="150"
                          onChange={(e) => {
                            const text = e.target.value
                            setBudgetText(text)
                            const pence = poundsToPence(text)
                            setCostFilters((prev) => ({
                              ...prev,
                              budgetPence: pence === 'invalid' ? prev.budgetPence : pence,
                              bucket: pence == null || pence === 'invalid' ? 'all' : prev.bucket,
                            }))
                          }}
                          className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-charcoal focus:border-sky-400 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="saved-stay" className="mb-1 block text-xs font-medium text-secondary">
                        Day out or overnight
                      </label>
                      <select
                        id="saved-stay"
                        value={costFilters.stay}
                        onChange={(e) => setCostFilters((prev) => ({ ...prev, stay: e.target.value as SavedCostFilters['stay'] }))}
                        className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-charcoal"
                      >
                        <option value="any">Either</option>
                        <option value="day">Day out</option>
                        <option value="overnight">Overnight</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="saved-miles" className="mb-1 block text-xs font-medium text-secondary">
                        How far
                      </label>
                      <select
                        id="saved-miles"
                        value={costFilters.maxMiles ?? ''}
                        onChange={(e) => setCostFilters((prev) => ({ ...prev, maxMiles: e.target.value ? Number(e.target.value) : null }))}
                        className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-charcoal"
                      >
                        <option value="">Any distance</option>
                        <option value="25">Within 25 miles</option>
                        <option value="50">Within 50 miles</option>
                        <option value="100">Within 100 miles</option>
                        <option value="200">Within 200 miles</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="saved-minutes" className="mb-1 block text-xs font-medium text-secondary">
                        Journey time each way
                      </label>
                      <select
                        id="saved-minutes"
                        value={costFilters.maxMinutes ?? ''}
                        onChange={(e) => setCostFilters((prev) => ({ ...prev, maxMinutes: e.target.value ? Number(e.target.value) : null }))}
                        className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-charcoal"
                      >
                        <option value="">Any time</option>
                        <option value="60">Up to 1 hour</option>
                        <option value="120">Up to 2 hours</option>
                        <option value="180">Up to 3 hours</option>
                      </select>
                    </div>
                  </div>

                  {costFilters.budgetPence != null && (
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
                      {([
                        ['all', 'All'],
                        ['fits', `Fits plan · ${costOutcome.counts.fits}`],
                        ['close', `Close · ${costOutcome.counts.close}`],
                        ['unpriced', `Needs estimate · ${costOutcome.counts.unpriced}`],
                        ['over', `Over · ${costOutcome.counts.over}`],
                      ] as [BudgetBucket, string][]).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={costFilters.bucket === value}
                          onClick={() => setCostFilters((prev) => ({ ...prev, bucket: value }))}
                          className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                            costFilters.bucket === value
                              ? 'bg-accent text-white'
                              : 'bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-secondary">
                    Estimates help you plan. An experience only counts as within your optional budget once every part is
                    filled in. Tap Estimate my visit to plan the cost and add anything missing.
                    {!travelProfile?.originLatitude && (
                      <>
                        {' '}
                        <Link href="/profile" className="text-accent hover:underline">
                          Add your home postcode
                        </Link>{' '}
                        to personalise journeys.
                      </>
                    )}
                    {costOutcome.withoutDistance > 0 &&
                      ` ${costOutcome.withoutDistance} ${costOutcome.withoutDistance === 1 ? 'experience has' : 'experiences have'} no distance yet, so ${costOutcome.withoutDistance === 1 ? 'is' : 'are'} left out.`}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {!loading && orderedItems.length > 0 && libraryTab === 'map' && (
          <div className="mb-8">
            <LibraryMapPreview items={orderedItems} />
            <p className="text-sm text-secondary mt-3">
              <Link href="/app/map" className="text-fibi-primary hover:underline">
                Open full map
              </Link>
            </p>
          </div>
        )}

        {!loading && libraryTab === 'boards' && (
          <div className="mb-8 space-y-5">
            {itineraries.length === 0 ? (
              <div className="rounded-[22px] border border-[color:var(--border-subtle)] bg-white px-6 py-12 text-center shadow-soft">
                <h2 className="text-lg font-medium text-charcoal mb-2">No travel boards yet</h2>
                <p className="text-sm text-secondary mb-4 max-w-sm mx-auto">
                  Organise saved experiences into a board for a trip. Share by link when you&apos;re ready.
                </p>
                <Button href="/app/calendar" size="sm">
                  Start a board
                </Button>
              </div>
            ) : (
              (() => {
                const openBoard = (id: string) => {
                  router.push(`/app/calendar?itinerary_id=${encodeURIComponent(id)}`)
                }
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                      {itineraries.map((board) => (
                        <TripBoardCard
                          key={board.id}
                          itinerary={board}
                          items={items}
                          sharees={collaboratorsByItinerary[board.id] ?? []}
                          onOpen={() => openBoard(board.id)}
                          unusableCovers={brandCovers}
                          onCheckDates={
                            board.user_id === user?.id
                              ? () => router.push(`/app/calendar?itinerary_id=${encodeURIComponent(board.id)}&dates=check`)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                    <p className="text-center">
                      <Link
                        href="/app/calendar"
                        className="text-sm font-medium text-accent hover:underline"
                      >
                        See all plans
                      </Link>
                    </p>
                  </>
                )
              })()
            )}
          </div>
        )}

        {/* Empty state */}
        {!loading && filteredItems.length === 0 && libraryTab === 'places' && (
          <div className="max-w-3xl mx-auto relative">
            {/* Subtle background visual - low opacity map-like pattern */}
            <div
              className="absolute inset-0 pointer-events-none opacity-[0.08]"
              aria-hidden
            >
              <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <pattern id="map-dots" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
                    <circle cx="4" cy="4" r="0.5" fill="currentColor" />
                    <circle cx="16" cy="12" r="0.5" fill="currentColor" />
                    <circle cx="8" cy="20" r="0.5" fill="currentColor" />
                    <circle cx="20" cy="6" r="0.5" fill="currentColor" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#map-dots)" />
              </svg>
            </div>
            {items.length > 0 ? (
              <div className="text-center py-14 md:py-20 relative">
                <h2 className="text-xl md:text-2xl font-medium text-charcoal mb-2">
                  No experiences match your filters
                </h2>
                <p className="text-base text-secondary mb-6 leading-relaxed">
                  Try adjusting your filters to see more results.
                </p>
                <Button onClick={clearFilters} size="sm">
                  Clear all filters
                </Button>
              </div>
            ) : (
              <div className="relative">
                <FirstRunCard hasTrip={itineraries.length > 0} />
              </div>
            )}
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-[22px] border border-[color:var(--border-subtle)] bg-white"
              >
                <div className="aspect-[4/5] animate-pulse bg-[color:var(--bg-inset)]" />
                <div className="space-y-2 p-3.5">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-[color:var(--bg-inset)]" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-[color:var(--bg-inset)]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Places grid */}
        {!loading && orderedItems.length > 0 && libraryTab === 'places' && (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-4 md:gap-4">
            {orderedItems.map((item) => {
              const itemCategories = parseItemField(item.category)
              return (
                <li key={item.id}>
                  <SavedPlaceCard
                    item={item}
                    category={itemCategories[0] || null}
                    layout="responsive"
                    price={(() => {
                      const p = prices.get(item.id)
                      if (!p) return null
                      if (profileChecked && p.roadMiles == null && p.basis !== 'saved' && travelProfile?.originLatitude == null) {
                        return { label: 'Add starting point', tone: 'neutral', href: '/profile' } as const
                      }
                      const tone = p.verdict === 'fits' ? 'ok' : p.verdict === 'over' ? 'over' : 'neutral'
                      if (!p.estimate.complete && p.verdict === 'over') {
                        return { label: 'Above your budget', tone, note: undefined } as const
                      }
                      return { label: p.label, tone, note: p.estimate.complete ? 'estimate' : undefined } as const
                    })()}
                    failedScreenshot={failedScreenshotIds.has(item.id)}
                    onScreenshotError={() =>
                      setFailedScreenshotIds((prev) => new Set(prev).add(item.id))
                    }
                    onToggleLiked={() => handleToggleIcon(item, 'liked')}
                    onTogglePlanned={() => handleToggleIcon(item, 'planned')}
                    onAddToTrip={(e) => handleItemClick(e, item)}
                  />
                </li>
              )
            })}
          </ul>
        )}

            {enrichToast ? (
              <p className="mb-3 text-sm text-[color:var(--text-secondary)]" role="status">
                {enrichToast}
              </p>
            ) : null}

            {placeGroups.needsLocation.length > 0 && (
              <section>
                <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.11em] text-[color:var(--text-tertiary)]">
                  Complete experience details
                </h2>
                <ul className="space-y-2">
                  {placeGroups.needsLocation.map((item) => {
                    const displayTitle = displayExperienceTitle(item)
                    const busy = enrichingId === item.id
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 rounded-[22px] border border-[color:var(--status-warn-bg)] bg-[color:var(--status-warn-bg)]/40 p-3.5"
                      >
                        <Link href={`/item/${item.id}`} className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-medium text-charcoal">
                            {displayTitle}
                          </h3>
                          <p className="mt-0.5 text-xs text-secondary">
                            Add where it is so it can be planned and priced
                          </p>
                        </Link>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setEnrichingId(item.id)
                            setEnrichToast(null)
                            try {
                              const res = await fetch(`/api/saved-items/${item.id}/enrich`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ mode: 'full' }),
                              })
                              if (!res.ok) {
                                setEnrichToast("That didn't work. Try again.")
                                return
                              }
                              setEnrichToast('Enriched. Opening…')
                              router.push(`/item/${item.id}`)
                              router.refresh()
                            } catch {
                              setEnrichToast("That didn't work. Try again.")
                            } finally {
                              setEnrichingId(null)
                            }
                          }}
                          className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
                        >
                          {busy ? 'Enriching…' : 'Enrich'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
      </main>

      {/* Floating Add Button - Mobile only */}
      <Link
        href="/add"
        className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center pointer-events-none md:hidden"
      >
        <span className="pointer-events-auto inline-flex items-center gap-2 h-12 px-5 rounded-full bg-accent text-white font-medium shadow-soft-md hover:bg-accent-hover transition-colors duration-fast">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Save an experience
        </span>
      </Link>

      {/* Filter Modal - Mobile only */}
      {showFilterModal && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setShowFilterModal(false)}
        >
          <div 
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl shadow-soft-md max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white px-4 py-4 flex items-center justify-between shadow-soft">
              <h2 className="text-lg font-medium text-charcoal">Filter</h2>
              <button
                onClick={() => setShowFilterModal(false)}
                className="text-secondary hover:text-charcoal"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="p-4 space-y-6">
              <div>
                <h3 className="text-xs font-medium text-secondary mb-3">Category</h3>
                <div className="overflow-x-auto pb-2 -mx-2 px-2">
                  <div className="flex gap-2 min-w-max">
                    <button
                      onClick={() => setFilters(prev => ({ ...prev, categories: [] }))}
                      className={`px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-fast ${
                        filters.categories.length === 0
                          ? 'bg-accent text-white'
                          : 'bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100'
                      }`}
                    >
                      All
                    </button>
                    {[...sortedCategories, ...sortedUserCustomCategories].map((category) => (
                      <button
                        key={category}
                        onClick={() => toggleFilter(category)}
                        className={`px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-fast ${
                          filters.categories.includes(category)
                            ? 'bg-accent text-white'
                            : 'bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100'
                        }`}
                      >
                        {formatCategoryLabel(category)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-medium text-secondary mb-2">Sort</h3>
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'default' | 'liked' | 'planned')}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-gray-100 text-secondary border-0"
                  aria-label="Sort order"
                >
                  <option value="default">Date added</option>
                  <option value="liked">Liked first</option>
                  <option value="planned">Planned first</option>
                </select>
              </div>
              <div>
                <h3 className="text-xs font-medium text-secondary mb-2">Group by</h3>
                <select
                  value={groupBy}
                  onChange={(e) =>
                    setGroupBy(e.target.value as 'none' | 'city' | 'liked' | 'planned')
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl bg-gray-100 text-secondary border-0"
                  aria-label="Group by"
                >
                  <option value="none">None</option>
                  <option value="city">City</option>
                  <option value="liked">Liked</option>
                  <option value="planned">Planned</option>
                </select>
              </div>

              <div className="pt-4 space-y-2">
                {activeFiltersCount > 0 && (
                  <button
                    onClick={clearFilters}
                    className="w-full px-4 py-2.5 text-sm font-medium text-secondary hover:text-charcoal rounded-xl hover:bg-gray-50"
                  >
                    Clear filters
                  </button>
                )}
                <Button onClick={() => setShowFilterModal(false)} fullWidth>
                  Done
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add to Trip Modal */}
      {showCalendarModal && selectedItemForCalendar && (
        <AddToTripModal
          item={selectedItemForCalendar}
          itineraries={itineraries}
          selectedItineraryId={selectedItineraryId}
          onItineraryChange={setSelectedItineraryId}
          onSave={handleSaveCalendar}
          onClose={() => {
            setShowCalendarModal(false)
            setSelectedItemForCalendar(null)
            setSelectedItineraryId(null)
          }}
          saving={savingCalendar}
        />
      )}
    </div>
  )
}

// Add to Trip Modal Component
interface AddToTripModalProps {
  item: SavedItem
  itineraries: Itinerary[]
  selectedItineraryId: string | null
  onItineraryChange: (id: string | null) => void
  onSave: () => void
  onClose: () => void
  saving: boolean
}

function AddToTripModal({
  item,
  itineraries,
  selectedItineraryId,
  onItineraryChange,
  onSave,
  onClose,
  saving,
}: AddToTripModalProps) {
  const [showCreateItinerary, setShowCreateItinerary] = useState(false)
  const [newItineraryName, setNewItineraryName] = useState('')
  const [creatingItinerary, setCreatingItinerary] = useState(false)
  const supabase = createClient()
  const alreadyOnTrip = Boolean(item.itinerary_id)
  const removingFromTrip = alreadyOnTrip && !selectedItineraryId
  const modalTitle = alreadyOnTrip ? 'Change plan' : 'Add to plan'
  const saveLabel = removingFromTrip ? 'Remove from plan' : 'Save'

  // Close on backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose()
    }
  }

  // Close on Escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  const handleCreateItinerary = async () => {
    if (!newItineraryName.trim()) return

    setCreatingItinerary(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) return

      const { data, error } = await supabase
        .from('itineraries')
        .insert({
          user_id: user.id,
          name: newItineraryName.trim(),
        })
        .select()
        .single()

      if (error) throw error

      if (data) {
        onItineraryChange(data.id)
        setShowCreateItinerary(false)
        setNewItineraryName('')
      }
    } catch (error) {
      console.error('Error creating trip:', error)
      alert("That plan couldn't be started. Try again.")
    } finally {
      setCreatingItinerary(false)
    }
  }

  const displayTitle = displayExperienceTitle(item)
  const parseField = (field: string | null): string[] => {
    if (!field) return []
    try {
      const parsed = JSON.parse(field)
      if (Array.isArray(parsed)) return parsed
    } catch {}
    return [field]
  }
  const modalCategories = parseField(item.category)
  const rawModalSummary = cleanDisplayText([displayCaption(item.description), item.notes].filter(Boolean).join(' '))
  const modalSummary = rawModalSummary ? rawModalSummary.slice(0, 160) + (rawModalSummary.length > 160 ? '…' : '') : ''
  const getPlatformStyle = (platform: string) => {
    const styles: Record<string, string> = {
      TikTok: 'bg-black text-white',
      Instagram: 'bg-gradient-to-r from-purple-500 to-pink-500 text-white',
      YouTube: 'bg-red-600 text-white',
    }
    return styles[platform] || 'bg-gray-700 text-white'
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 p-4"
      onClick={handleBackdropClick}
    >
      <div className="bg-white rounded-t-2xl md:rounded-2xl max-w-md w-full max-h-[90vh] overflow-hidden shadow-xl flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-gray-200 flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">{modalTitle}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors ml-2 flex-shrink-0"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Place preview (same as home page card) */}
          <div className="rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
            <div className="aspect-[4/3] relative overflow-hidden">
              {item.screenshot_url ? (
                <>
                  <img
                    src={item.screenshot_url}
                    alt={displayTitle}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-black/70 text-white text-xs rounded">
                    Screenshot
                  </div>
                </>
              ) : (
                <EmbedPreview
                  url={item.url}
                  thumbnailUrl={item.thumbnail_url}
                  platform={item.platform}
                  displayTitle={displayTitle}
                  placeName={item.place_name}
                  category={item.category}
                />
              )}
              <div className={`absolute bottom-2 left-2 px-2 py-1 rounded text-xs font-medium ${getPlatformStyle(item.platform)}`}>
                {item.platform}
              </div>
            </div>
            <div className="p-3 space-y-2">
              <h3 className="font-medium text-gray-900 text-sm line-clamp-2">{displayTitle}</h3>
              {(item.location_city || item.location_country) && (
                <p className="text-xs text-gray-600">
                  {[item.location_city, item.location_country].filter(Boolean).join(', ')}
                </p>
              )}
              {(modalCategories.length > 0 || item.liked || item.planned) && (
                <div className="flex flex-wrap gap-1.5 items-center">
                  {modalCategories.map((cat, idx) => (
                    <span key={`c-${idx}`} className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-xs">
                      {formatCategoryLabel(cat)}
                    </span>
                  ))}
                  {item.liked && (
                    <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/10 text-gray-700 text-xs" title="Liked">
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg>
                    </span>
                  )}
                  {item.planned && (
                    <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/10 text-gray-700 text-xs" title="Planned">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                    </span>
                  )}
                </div>
              )}
              {modalSummary && (
                <p className="text-xs text-gray-500 line-clamp-2">
                  {modalSummary}
                </p>
              )}
              <Link
                href={`/item/${item.id}`}
                className="inline-block text-xs font-medium text-gray-600 hover:text-gray-900 pt-1"
              >
                View full place →
              </Link>
            </div>
          </div>

          {/* Trip selector */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Plan
            </label>
            <div className="space-y-2">
              <select
                value={selectedItineraryId || ''}
                onChange={(e) => onItineraryChange(e.target.value || null)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-gray-900 focus:border-gray-900 bg-white"
              >
                <option value="">No plan</option>
                {itineraries.map((itinerary) => (
                  <option key={itinerary.id} value={itinerary.id}>
                    {itinerary.name}
                  </option>
                ))}
              </select>
              {!showCreateItinerary ? (
                <button
                  onClick={() => setShowCreateItinerary(true)}
                  className="w-full px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  + Start a new plan
                </button>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newItineraryName}
                    onChange={(e) => setNewItineraryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newItineraryName.trim()) {
                        handleCreateItinerary()
                      }
                    }}
                    placeholder="Plan name"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-gray-900 focus:border-gray-900"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleCreateItinerary}
                      disabled={!newItineraryName.trim() || creatingItinerary}
                      className="flex-1 px-4 py-2 text-sm font-medium bg-accent text-white rounded-full hover:bg-accent-hover transition-colors duration-fast disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {creatingItinerary ? 'Creating…' : 'Start plan'}
                    </button>
                    <button
                      onClick={() => {
                        setShowCreateItinerary(false)
                        setNewItineraryName('')
                      }}
                      className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="border-t border-gray-200 p-5 bg-gray-50 space-y-3">
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-white transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onSave}
              disabled={saving}
              className="flex-1 bg-accent text-white py-3 px-4 rounded-full font-medium hover:bg-accent-hover transition-colors duration-fast disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (removingFromTrip ? 'Removing…' : 'Saving…') : saveLabel}
            </button>
          </div>
          <p className="text-center text-xs text-gray-500">
            Open them in{' '}
            <Link href="/app/calendar" className="font-medium text-gray-700 hover:text-gray-900">
              Plans
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  )
}
