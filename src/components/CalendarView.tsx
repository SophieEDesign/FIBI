'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SavedItem, Itinerary } from '@/types/database'
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  TouchSensor,
  closestCenter,
  DragEndEvent,
  DragStartEvent,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core'
import { cleanDisplayText, displayExperienceTitle, getHostname, isMobileDevice } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/image-proxy'
import { requestPersistThumbnail } from '@/lib/persist-thumbnail-client'
import Link from 'next/link'
import LinkPreview from '@/components/LinkPreview'
import EmbedPreview from '@/components/EmbedPreview'
import PlaceDetailDrawer from '@/components/PlaceDetailDrawer'
import CreateItineraryModal from '@/components/CalendarView/CreateItineraryModal'
import TripPlanView from '@/components/CalendarView/TripPlanView'
import PublicBoardDirectoryBar from '@/components/PublicBoardDirectoryBar'
import VideoFeed from '@/components/VideoFeed'
import { isVideoTypeItem } from '@/components/TripVideoViewer'
import TripBoardCard from '@/components/TripBoardCard'
import LibraryMapPreview from '@/components/LibraryMapPreview'
import TripCostSummary from '@/components/TripCostSummary'
import ShareeAvatars, { type ShareePerson } from '@/components/ShareeAvatars'
import { useCostData } from '@/lib/costing/use-cost-data'
import { totalForTrip } from '@/lib/costing/trip-places'
import { tripTotalLabel } from '@/lib/costing/trip-total'
import { matchesTripFilter, type TripBoardFilter } from '@/lib/trip-board-meta'
import { validateTripDates } from '@/lib/trip-days'
import { persistTripPositions, removePlaceFromTrip } from '@/lib/trip-place-writes'
import { AnalyticsEvents, trackEvent } from '@/lib/analytics'
import TripBoardMap from '@/components/CalendarView/TripRouteMap'
import AddFromSavedModal from '@/components/CalendarView/AddFromSavedModal'
import { useSearchParams } from 'next/navigation'
import type { User } from '@supabase/supabase-js'

interface CalendarViewProps {
  user: User
  initialItineraries?: Itinerary[]
  initialItems?: SavedItem[]
}

interface CalendarDay {
  date: Date
  items: SavedItem[]
  isCurrentMonth: boolean
  isToday: boolean
}

export default function CalendarView({
  user,
  initialItineraries,
  initialItems,
}: CalendarViewProps) {
  const [items, setItems] = useState<SavedItem[]>(initialItems ?? [])
  const [itineraries, setItineraries] = useState<Itinerary[]>(initialItineraries ?? [])
  const [loading, setLoading] = useState(!(initialItems && initialItineraries))
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draggedItem, setDraggedItem] = useState<SavedItem | null>(null)
  const [selectedItem, setSelectedItem] = useState<SavedItem | null>(null)
  const [isMobile, setIsMobile] = useState(false)
  const [showCreateItineraryModal, setShowCreateItineraryModal] = useState(false)
  const [newItineraryName, setNewItineraryName] = useState('')
  const [creatingItinerary, setCreatingItinerary] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareStep, setShareStep] = useState<'choose' | 'link'>('choose')
  const [shareType, setShareType] = useState<'copy' | 'collaborate'>('copy')
  const [shareCollaborators, setShareCollaborators] = useState<ShareePerson[]>([])
  /** Collaborate sharees keyed by itinerary id — for plan card initials. */
  const [collaboratorsByItinerary, setCollaboratorsByItinerary] = useState<Record<string, ShareePerson[]>>({})
  /** Trip ids whose collaborators have been loaded successfully. */
  const [collaboratorsLoadedFor, setCollaboratorsLoadedFor] = useState<Set<string>>(() => new Set())
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareToken, setShareToken] = useState<string | null>(null)
  const [shareCostsVisible, setShareCostsVisible] = useState(false)
  const [savingShareCosts, setSavingShareCosts] = useState(false)
  const [loadingShare, setLoadingShare] = useState(false)
  const [publishingBoard, setPublishingBoard] = useState(false)
  const [boardUrl, setBoardUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteNote, setInviteNote] = useState('')
  const [sendingInvite, setSendingInvite] = useState(false)
  const [inviteSent, setInviteSent] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [showRemoveItineraryModal, setShowRemoveItineraryModal] = useState(false)
  const [removingItinerary, setRemovingItinerary] = useState(false)
  const [tripNotesOpen, setTripNotesOpen] = useState(false)
  const [tripNotesValue, setTripNotesValue] = useState('')
  const [savingTripNotes, setSavingTripNotes] = useState(false)
  const [editingTripDates, setEditingTripDates] = useState(false)
  const [editTripStart, setEditTripStart] = useState('')
  const [editTripEnd, setEditTripEnd] = useState('')
  const [tripDateError, setTripDateError] = useState<string | null>(null)
  const [savingTripDates, setSavingTripDates] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const [itineraryComments, setItineraryComments] = useState<{ id: string; user_id: string; body: string; created_at: string; author_name: string }[]>([])
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [newCommentBody, setNewCommentBody] = useState('')
  const [postingComment, setPostingComment] = useState(false)
  const [unplannedLocationFilters, setUnplannedLocationFilters] = useState<string[]>([])
  const [unplannedCategoryFilters, setUnplannedCategoryFilters] = useState<string[]>([])
  const [unplannedViewMode, setUnplannedViewMode] = useState<'grid' | 'list'>('grid')
  const [tripContentView, setTripContentView] = useState<'board' | 'calendar' | 'videos'>('board')
  const [boardSort, setBoardSort] = useState<'position' | 'title' | 'date-added' | 'category'>('position')
  const [boardGroupBy, setBoardGroupBy] = useState<'none' | 'category' | 'location' | 'liked' | 'planned'>('none')
  const [showLocationDropdown, setShowLocationDropdown] = useState(false)
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false)
  const [isUnplannedExpanded, setIsUnplannedExpanded] = useState(false) // Mobile dropdown state
  const [tripPickerOpen, setTripPickerOpen] = useState(false) // Mobile trip switcher overlay
  const [tripBoardFilter, setTripBoardFilter] = useState<TripBoardFilter>('all')
  const [justCreatedTripId, setJustCreatedTripId] = useState<string | null>(null)
  const [planTogetherTripId, setPlanTogetherTripId] = useState<string | null>(null)
  const [showAddFromSaved, setShowAddFromSaved] = useState(false)
  const [locationSearch, setLocationSearch] = useState('')
  const [categorySearch, setCategorySearch] = useState('')
  const locationDropdownRef = useRef<HTMLDivElement>(null)
  const categoryDropdownRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()
  const searchParams = useSearchParams()
  const costData = useCostData(user?.id)
  const tripCostLabels = useMemo(() => {
    const labels: Record<string, string | null> = {}
    for (const trip of itineraries) {
      const places = items.filter((i) => i.itinerary_id === trip.id)
      labels[trip.id] =
        places.length > 0 ? tripTotalLabel(totalForTrip(places, costData.profile, costData.scenarios)) : null
    }
    return labels
  }, [itineraries, items, costData.profile, costData.scenarios])

  useEffect(() => {
    if (searchParams.get('new') !== '1') return
    setShowCreateItineraryModal(true)
    const url = new URL(window.location.href)
    url.searchParams.delete('new')
    const next = url.pathname + (url.search ? url.search : '')
    window.history.replaceState(null, '', next)
  }, [searchParams])

  // Prefer local selection so opening/closing a trip does not soft-navigate the
  // force-dynamic calendar page (that remount caused flicker / snap-back).
  // Trust window.location over Next searchParams — replaceState updates the former only.
  const readItineraryIdFromWindow = () => {
    if (typeof window === 'undefined') return null
    const sp = new URLSearchParams(window.location.search)
    return sp.get('itinerary_id') || sp.get('itinerary') || null
  }
  const urlItineraryId =
    searchParams.get('itinerary_id') || searchParams.get('itinerary') || null
  const [selectedItineraryId, setSelectedItineraryIdState] = useState<string | null>(
    () => readItineraryIdFromWindow() ?? urlItineraryId
  )

  // Sync when Next searchParams change (shared links / full navigations). Prefer browser URL.
  useEffect(() => {
    setSelectedItineraryIdState(readItineraryIdFromWindow() ?? urlItineraryId)
  }, [urlItineraryId])

  const setSelectedItineraryId = (id: string | null) => {
    setSelectedItineraryIdState(id)
    const nextUrl = id
      ? `/app/calendar?itinerary_id=${encodeURIComponent(id)}`
      : '/app/calendar'
    if (typeof window !== 'undefined') {
      window.history.replaceState(window.history.state, '', nextUrl)
    }
  }

  // Drop stale deep links only after load finished — never while the list is still empty mid-fetch.
  useEffect(() => {
    if (loading || !selectedItineraryId) return
    if (itineraries.some((i) => i.id === selectedItineraryId)) return
    // Client-only load path: wait until we actually have a list (or confirmed empty after load).
    if (!initialItineraries && itineraries.length === 0) return
    setSelectedItineraryId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot clear via setter
  }, [loading, selectedItineraryId, itineraries, initialItineraries])

  // Detect mobile device
  useEffect(() => {
    setIsMobile(isMobileDevice())
    const handleResize = () => {
      setIsMobile(isMobileDevice())
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Enable drag sensors for both desktop and mobile
  // TouchSensor has a delay to allow taps, but enables drag after brief hold
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200, // Slight delay allows taps, but enables drag after brief hold
        tolerance: 8, // Small movement tolerance
      },
    })
  )

  useEffect(() => {
    if (!user) {
      console.log('CalendarView: No user available yet')
      return
    }
    // Server already provided the initial list — skip blank loading flash.
    if (initialItems && initialItineraries) {
      return
    }
    console.log('CalendarView: User available, loading data', { userId: user.id })
    loadItems()
    loadItineraries()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const loadItems = async () => {
    if (!user) return

    try {
      // Load all items - filtering by itinerary happens in useMemo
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

  const handleRemovePlaceFromTrip = async (item: SavedItem) => {
    if (!confirm('Remove from this trip? It stays in your saved places.')) return

    const remaining = tripPlacesOrdered.filter((p) => p.id !== item.id)
    const { error } = await removePlaceFromTrip({
      supabase,
      itemId: item.id,
      remainingOrdered: remaining,
    })
    if (error) {
      console.error('Error removing from trip:', error)
      alert("That didn't work. Try again.")
      return
    }

    setItems((prev) => {
      const next = prev.map((i) =>
        i.id === item.id
          ? { ...i, itinerary_id: null, trip_position: null, planned_date: null }
          : i
      )
      return next.map((i) => {
        const pos = remaining.findIndex((r) => r.id === i.id)
        return pos === -1 ? i : { ...i, trip_position: pos }
      })
    })
    setSelectedItem((prev) => (prev?.id === item.id ? null : prev))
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

      if (error) {
        setCollaboratorsByItinerary({})
        return
      }
      if (!rows?.length) {
        setCollaboratorsByItinerary({})
        setCollaboratorsLoadedFor(new Set(itineraryIds))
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
      setCollaboratorsLoadedFor(new Set(itineraryIds))
    } catch (err) {
      console.error('Error loading trip collaborators:', err)
      setCollaboratorsByItinerary({})
    }
  }

  const itineraryIdsKey = itineraries.map((t) => t.id).join(',')
  useEffect(() => {
    if (!user) return
    void loadCollaboratorsForItineraries(itineraryIdsKey ? itineraryIdsKey.split(',') : [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, itineraryIdsKey])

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
        setItineraries(data || [])
      }
    } catch (error) {
      console.error('Error loading itineraries:', error)
      setItineraries([])
      setCollaboratorsByItinerary({})
    }
  }

  const loadComments = async (itineraryId: string, retryOnce = false) => {
    if (!user) return
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: HeadersInit = {}
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`
      const res = await fetch(`/api/itinerary/${itineraryId}/comments`, { credentials: 'include', headers })
      if (res.ok) {
        const data = await res.json()
        setItineraryComments(data)
      } else if (res.status === 401 && !retryOnce) {
        // Session may not have been sent yet; retry once after a short delay
        setTimeout(() => loadComments(itineraryId, true), 400)
      } else {
        setItineraryComments([])
      }
    } catch {
      setItineraryComments([])
    }
  }

  const postComment = async () => {
    if (!selectedItineraryId || !newCommentBody.trim() || !user) return
    setPostingComment(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: HeadersInit = { 'Content-Type': 'application/json' }
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`
      const res = await fetch(`/api/itinerary/${selectedItineraryId}/comments`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ body: newCommentBody.trim() }),
      })
      if (res.ok) {
        setNewCommentBody('')
        await loadComments(selectedItineraryId)
      }
    } catch (err) {
      console.error('Failed to post comment:', err)
    } finally {
      setPostingComment(false)
    }
  }

  const loadShareCollaborators = async (itineraryId: string) => {
    if (!user) return
    try {
      const { data: rows, error } = await supabase
        .from('itinerary_collaborators')
        .select('user_id, invited_email')
        .eq('itinerary_id', itineraryId)

      if (error || !rows?.length) {
        setShareCollaborators([])
        setCollaboratorsByItinerary((prev) => {
          if (!(itineraryId in prev)) return prev
          const next = { ...prev }
          delete next[itineraryId]
          return next
        })
        return
      }
      const userIds = rows.map((r) => r.user_id).filter(Boolean) as string[]
      let people: ShareePerson[]
      if (userIds.length === 0) {
        people = rows.map((r) => ({ ...r, full_name: null }))
      } else {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds)
        const nameByUserId = new Map((profiles || []).map((p) => [p.id, p.full_name]))
        people = rows.map((r) => ({
          user_id: r.user_id,
          invited_email: r.invited_email,
          full_name: r.user_id ? (nameByUserId.get(r.user_id) ?? null) : null,
        }))
      }
      setShareCollaborators(people)
      setCollaboratorsByItinerary((prev) => ({ ...prev, [itineraryId]: people }))
    } catch (err) {
      console.error('Error loading collaborators:', err)
      setShareCollaborators([])
    }
  }

  const createItinerary = async (name: string) => {
    if (!user || !name.trim()) return null

    try {
      const { data, error } = await supabase
        .from('itineraries')
        .insert({
          user_id: user.id,
          name: name.trim(),
        })
        .select()
        .single()

      if (error) throw error

      if (data) {
        setItineraries((prev) => [data, ...prev])
        return data
      }
      return null
    } catch (error) {
      console.error('Error creating itinerary:', error)
      return null
    }
  }

  const handleCreateItinerary = async () => {
    if (!newItineraryName.trim() || creatingItinerary) return

    setCreatingItinerary(true)
    const newItinerary = await createItinerary(newItineraryName)
    setCreatingItinerary(false)

    if (newItinerary) {
      setJustCreatedTripId(newItinerary.id)
      setSelectedItineraryId(newItinerary.id)
      setShowCreateItineraryModal(false)
      setNewItineraryName('')
    }
  }

  const handleShareItinerary = async (initialType: 'copy' | 'collaborate' = 'copy') => {
    if (!selectedItineraryId) {
      console.warn('Cannot share: No itinerary selected')
      return
    }
    setShareStep('choose')
    setShareUrl(null)
    setShareToken(null)
    setShareType(initialType)
    setCopied(false)
    trackEvent(AnalyticsEvents.shareOpen, { source: 'plans' })
    const current = itineraries.find((i) => i.id === selectedItineraryId)
    setShareCostsVisible(current?.share_costs_visible === true)
    setInviteError(null)
    setInviteSent(false)
    setShowShareModal(true)
  }

  const selectedItinerary = useMemo(
    () => itineraries.find((i) => i.id === selectedItineraryId) || null,
    [itineraries, selectedItineraryId]
  )

  const handlePublishTripBoard = async () => {
    if (!selectedItineraryId) return
    setPublishingBoard(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: HeadersInit = { 'Content-Type': 'application/json' }
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`
      }
      const isPublished = !!selectedItinerary?.published_at
      const response = await fetch(`/api/itinerary/${selectedItineraryId}/publish`, {
        method: isPublished ? 'DELETE' : 'POST',
        credentials: 'include',
        headers,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || (isPublished ? 'Failed to stop sharing' : 'Failed to share board'))
      }
      if (isPublished) {
        setItineraries((prev) =>
          prev.map((i) =>
            i.id === selectedItineraryId
              ? { ...i, published_at: null, directory_status: 'unlisted' }
              : i
          )
        )
        setBoardUrl(null)
      } else {
        setItineraries((prev) =>
          prev.map((i) =>
            i.id === selectedItineraryId
              ? {
                  ...i,
                  published_at: data.published_at,
                  public_slug: data.public_slug,
                }
              : i
          )
        )
        setBoardUrl(data.board_url || null)
        trackEvent(AnalyticsEvents.tripPublish)
        if (data.board_url && navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(data.board_url)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
          } catch {
            // The board is published; the link can still be copied by hand.
          }
        }
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setPublishingBoard(false)
    }
  }

  // Sync board URL when selection changes
  useEffect(() => {
    if (selectedItinerary?.published_at && selectedItinerary.public_slug) {
      const base =
        typeof window !== 'undefined' ? window.location.origin : 'https://fibi.world'
      setBoardUrl(`${base}/board/${selectedItinerary.public_slug}`)
    } else {
      setBoardUrl(null)
    }
  }, [selectedItinerary])

  const handleShareContinue = async () => {
    if (!selectedItineraryId) return
    setLoadingShare(true)
    setCopied(false)
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !session) {
        throw new Error('You must be logged in to share itineraries')
      }
      const headers: HeadersInit = { 'Content-Type': 'application/json' }
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`
      }
      const response = await fetch('/api/itinerary/share', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ itinerary_id: selectedItineraryId, share_type: shareType }),
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || 'Failed to generate share link')
      }
      const data = await response.json()
      if (!data.share_url || !data.share_token) {
        throw new Error('Invalid response from server')
      }
      setShareUrl(data.share_url)
      setShareToken(data.share_token)
      setShareStep('link')
    } catch (error: any) {
      console.error('Error sharing itinerary:', error)
      alert(error.message || 'Failed to generate share link. Please try again.')
    } finally {
      setLoadingShare(false)
    }
  }

  const handleCopyLink = async () => {
    if (!shareUrl) return
    await copyToClipboard(shareUrl)
  }

  const copyToClipboard = async (link: string) => {

    try {
      // Fallback for older browsers
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link)
      } else {
        // Fallback: create temporary textarea element
        const textarea = document.createElement('textarea')
        textarea.value = link
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Error copying link:', error)
      // Try fallback method
      try {
        const textarea = document.createElement('textarea')
        textarea.value = link
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch (fallbackError) {
        alert('Failed to copy link. Please select and copy it manually.')
      }
    }
  }

  const handleRevokeShare = async () => {
    if (!shareToken) return

    try {
      const response = await fetch(`/api/itinerary/share/${shareToken}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      if (!response.ok) {
        throw new Error('Failed to revoke share link')
      }

      setShareUrl(null)
      setShareToken(null)
      setShowShareModal(false)
    } catch (error) {
      console.error('Error revoking share:', error)
      alert('Failed to revoke share link. Please try again.')
    }
  }

  const saveTripDates = async () => {
    if (!user || !selectedItineraryId) return
    const dateError = validateTripDates(editTripStart || null, editTripEnd || null)
    if (dateError) {
      setTripDateError(dateError)
      return
    }
    setTripDateError(null)
    setSavingTripDates(true)
    try {
      const { error } = await supabase
        .from('itineraries')
        .update({
          start_date: editTripStart || null,
          end_date: editTripEnd || null,
        })
        .eq('id', selectedItineraryId)
        .eq('user_id', user.id)
      if (error) throw error
      setItineraries((prev) =>
        prev.map((t) =>
          t.id === selectedItineraryId
            ? { ...t, start_date: editTripStart || null, end_date: editTripEnd || null }
            : t
        )
      )
      setEditingTripDates(false)
    } catch (err) {
      console.error('Error saving trip dates:', err)
      setTripDateError("That didn't work. Try again.")
    } finally {
      setSavingTripDates(false)
    }
  }

  const saveTripNotes = async (notes: string) => {
    if (!user || !selectedItineraryId) return
    setSavingTripNotes(true)
    try {
      const { error } = await supabase
        .from('itineraries')
        .update({ notes: notes || null })
        .eq('id', selectedItineraryId)
        .eq('user_id', user.id)
      if (error) throw error
      setItineraries((prev) =>
        prev.map((t) =>
          t.id === selectedItineraryId ? { ...t, notes: notes || null } : t
        )
      )
    } catch (err) {
      console.error('Error saving trip notes:', err)
    } finally {
      setSavingTripNotes(false)
    }
  }

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user || !selectedItineraryId) return
    setUploadingCover(true)
    try {
      const ext = file.name.split('.').pop() || 'jpg'
      const path = `${user.id}/trip-covers/${selectedItineraryId}.${ext}`
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('screenshots')
        .upload(path, file, { upsert: true })
      if (uploadError) throw uploadError
      const { data: urlData } = supabase.storage.from('screenshots').getPublicUrl(uploadData.path)
      const coverUrl = urlData.publicUrl
      const { error: updateError } = await supabase
        .from('itineraries')
        .update({ cover_image_url: coverUrl })
        .eq('id', selectedItineraryId)
        .eq('user_id', user.id)
      if (updateError) throw updateError
      setItineraries((prev) =>
        prev.map((t) =>
          t.id === selectedItineraryId ? { ...t, cover_image_url: coverUrl } : t
        )
      )
    } catch (err) {
      console.error('Error uploading cover:', err)
      alert('Failed to upload cover image.')
    } finally {
      setUploadingCover(false)
      e.target.value = ''
    }
  }

  const handleRemoveItinerary = async () => {
    if (!user || !selectedItineraryId) return
    setRemovingItinerary(true)
    try {
      const { error } = await supabase
        .from('itineraries')
        .delete()
        .eq('id', selectedItineraryId)
        .eq('user_id', user.id)

      if (error) throw error
      setSelectedItineraryId(null)
      setShowRemoveItineraryModal(false)
      await loadItineraries()
      await loadItems()
    } catch (error) {
      console.error('Error removing itinerary:', error)
      alert('Failed to remove trip. Please try again.')
    } finally {
      setRemovingItinerary(false)
    }
  }

  // Load collaborators when share modal is on link step and share type is collaborate
  useEffect(() => {
    if (showShareModal && shareStep === 'link' && selectedItineraryId && shareType === 'collaborate') {
      loadShareCollaborators(selectedItineraryId)
    } else {
      setShareCollaborators([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showShareModal, shareStep, selectedItineraryId, shareType])

  // Load comments when an itinerary is selected
  useEffect(() => {
    if (selectedItineraryId && user) {
      loadComments(selectedItineraryId)
    } else {
      setItineraryComments([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedItineraryId, user])

  // Sync trip notes value when itinerary changes
  useEffect(() => {
    if (selectedItineraryId) {
      const trip = itineraries.find((t) => t.id === selectedItineraryId)
      setTripNotesValue(trip?.notes ?? '')
    } else {
      setTripNotesValue('')
    }
  }, [selectedItineraryId, itineraries])

  // Load existing share when itinerary is selected (only when share modal is closed so we don't overwrite the choose step)
  useEffect(() => {
    if (!selectedItineraryId || selectedItineraryId === null || showShareModal) {
      if (!selectedItineraryId) {
        setShareUrl(null)
        setShareToken(null)
      }
      return
    }

    const checkExistingShare = async () => {
      try {
        const { data: shares, error } = await supabase
          .from('itinerary_shares')
          .select('share_token')
          .eq('itinerary_id', selectedItineraryId)
          .is('revoked_at', null)
          .maybeSingle()

        if (!error && shares) {
          const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin
          const url = `${baseUrl}/share/itinerary/${shares.share_token}`
          setShareUrl(url)
          setShareToken(shares.share_token)
        } else {
          setShareUrl(null)
          setShareToken(null)
        }
      } catch (error) {
        console.error('Error checking existing share:', error)
        setShareUrl(null)
        setShareToken(null)
      }
    }

    checkExistingShare()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedItineraryId, showShareModal])

  // Filter items based on selected itinerary
  const filteredItems = useMemo(() => {
    if (selectedItineraryId === null) {
      // "All" tab - show all items
      return items
    } else {
      // Show only items in the selected itinerary
      return items.filter((item) => item.itinerary_id === selectedItineraryId)
    }
  }, [items, selectedItineraryId])

  // Trip places in display order (trip_position ASC NULLS LAST, then created_at)
  const tripPlacesOrdered = useMemo(() => {
    if (!selectedItineraryId) return []
    return [...filteredItems].sort((a, b) => {
      const posA = a.trip_position ?? 999999
      const posB = b.trip_position ?? 999999
      if (posA !== posB) return posA - posB
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    })
  }, [selectedItineraryId, filteredItems])

  // "Plan this with someone" nudge: once per owned trip with no collaborators.
  const planTogetherEligible =
    !!selectedItinerary &&
    selectedItinerary.user_id === user?.id &&
    collaboratorsLoadedFor.has(selectedItinerary.id) &&
    (collaboratorsByItinerary[selectedItinerary.id] ?? []).length === 0 &&
    (tripPlacesOrdered.length > 0 || justCreatedTripId === selectedItinerary.id)

  const planTogetherRef = useRef<string | null>(null)
  const dismissPlanTogether = () => {
    planTogetherRef.current = null
    setPlanTogetherTripId(null)
  }

  useEffect(() => {
    if (planTogetherRef.current !== selectedItineraryId) {
      planTogetherRef.current = null
      setPlanTogetherTripId(null)
    }
    if (!selectedItineraryId || !planTogetherEligible || planTogetherRef.current) return
    const key = `fibi_plan_together_dismissed_${selectedItineraryId}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, 'true')
    } catch {
      // Storage unavailable: still show it for this visit.
    }
    planTogetherRef.current = selectedItineraryId
    setPlanTogetherTripId(selectedItineraryId)
  }, [selectedItineraryId, planTogetherEligible])

  useEffect(() => {
    setShowAddFromSaved(false)
  }, [selectedItineraryId])

  // Board display: sorted flat list or grouped by category/location (for Board tab only)
  type BoardGroup = { label: string; items: SavedItem[] }
  const boardDisplay = useMemo((): { flat: SavedItem[] } | { groups: BoardGroup[] } => {
    if (!selectedItineraryId || tripPlacesOrdered.length === 0) return { flat: [] }
    const getCategoryLabel = (item: SavedItem): string => {
      if (!item.category) return 'Other'
      try {
        const parsed = JSON.parse(item.category)
        const arr = Array.isArray(parsed) ? parsed : [parsed]
        return (arr[0] && String(arr[0]).trim()) || 'Other'
      } catch {
        return (item.category && String(item.category).trim()) || 'Other'
      }
    }
    const getLocationLabel = (item: SavedItem): string =>
      (item.location_city && item.location_city.trim()) || (item.location_country && item.location_country.trim()) || 'No location'
    const sortItems = (list: SavedItem[]) => {
      const copy = [...list]
      if (boardSort === 'position') return copy
      if (boardSort === 'title') {
        const title = (i: SavedItem) => (i.title || i.place_name || getHostname(i.url) || '').toLowerCase()
        return copy.sort((a, b) => title(a).localeCompare(title(b)))
      }
      if (boardSort === 'date-added') {
        return copy.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      }
      if (boardSort === 'category') {
        return copy.sort((a, b) => getCategoryLabel(a).localeCompare(getCategoryLabel(b)))
      }
      return copy
    }
    const sorted = sortItems(tripPlacesOrdered)
    if (boardGroupBy === 'none') return { flat: sorted }
    if (boardGroupBy === 'category') {
      const byCategory = new Map<string, SavedItem[]>()
      for (const item of sorted) {
        const label = getCategoryLabel(item)
        if (!byCategory.has(label)) byCategory.set(label, [])
        byCategory.get(label)!.push(item)
      }
      const groups: BoardGroup[] = Array.from(byCategory.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([label, items]) => ({ label, items }))
      return { groups }
    }
    if (boardGroupBy === 'location') {
      const byLocation = new Map<string, SavedItem[]>()
      for (const item of sorted) {
        const label = getLocationLabel(item)
        if (!byLocation.has(label)) byLocation.set(label, [])
        byLocation.get(label)!.push(item)
      }
      const groups: BoardGroup[] = Array.from(byLocation.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([label, items]) => ({ label, items }))
      return { groups }
    }
    if (boardGroupBy === 'liked') {
      const liked: SavedItem[] = []
      const notLiked: SavedItem[] = []
      for (const item of sorted) {
        if (item.liked) liked.push(item)
        else notLiked.push(item)
      }
      const groups: BoardGroup[] = [
        ...(liked.length > 0 ? [{ label: 'Liked', items: liked }] : []),
        ...(notLiked.length > 0 ? [{ label: 'Not liked', items: notLiked }] : []),
      ]
      return { groups }
    }
    if (boardGroupBy === 'planned') {
      const planned: SavedItem[] = []
      const notPlanned: SavedItem[] = []
      for (const item of sorted) {
        if (item.planned) planned.push(item)
        else notPlanned.push(item)
      }
      const groups: BoardGroup[] = [
        ...(planned.length > 0 ? [{ label: 'Planned', items: planned }] : []),
        ...(notPlanned.length > 0 ? [{ label: 'Not planned', items: notPlanned }] : []),
      ]
      return { groups }
    }
    return { flat: sorted }
  }, [selectedItineraryId, tripPlacesOrdered, boardSort, boardGroupBy])

  const handleAddFromSaved = async (itemIds: string[]) => {
    if (!selectedItineraryId || itemIds.length === 0) return
    const tripId = selectedItineraryId
    const existing = tripPlacesOrdered
    try {
      const positions = new Map<string, number>()
      let next = 0
      if (existing.some((p) => p.trip_position == null)) {
        // Unnumbered places sort last, so number the current order before appending.
        const { error } = await persistTripPositions(supabase, existing)
        if (error) throw error
        existing.forEach((p, i) => positions.set(p.id, i))
        next = existing.length
      } else {
        const { data: maxRow, error } = await supabase
          .from('saved_items')
          .select('trip_position')
          .eq('itinerary_id', tripId)
          .not('trip_position', 'is', null)
          .order('trip_position', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (error) throw error
        next = maxRow?.trip_position != null ? maxRow.trip_position + 1 : 0
      }

      const added = new Map(itemIds.map((id, i) => [id, next + i]))
      const results = await Promise.all(
        [...added].map(([id, trip_position]) =>
          supabase
            .from('saved_items')
            .update({ itinerary_id: tripId, trip_position, planned_date: null })
            .eq('id', id)
            .eq('user_id', user.id)
            .select('id')
        )
      )
      const failed = results.find((r) => r.error || !r.data?.length)
      if (failed) throw failed.error ?? new Error('Place was not added')

      setItems((prev) =>
        prev.map((item) => {
          const addedPos = added.get(item.id)
          if (addedPos !== undefined) {
            return { ...item, itinerary_id: tripId, trip_position: addedPos, planned_date: null }
          }
          const pos = positions.get(item.id)
          return pos === undefined ? item : { ...item, trip_position: pos }
        })
      )
      setShowAddFromSaved(false)
    } catch (err) {
      console.error('Error adding saved places to trip:', err)
      alert("That didn't work. Try again.")
      setShowAddFromSaved(false)
      await loadItems()
    }
  }

  const boardOrder = useMemo(
    () => ('flat' in boardDisplay ? boardDisplay.flat : boardDisplay.groups.flatMap((g) => g.items)),
    [boardDisplay]
  )

  // Generate calendar days for current month (kept for reference but not rendered in new UI)
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const startDate = new Date(firstDay)
    startDate.setDate(startDate.getDate() - startDate.getDay()) // Start from Sunday

    const days: CalendarDay[] = []
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    for (let i = 0; i < 42; i++) {
      const date = new Date(startDate)
      date.setDate(startDate.getDate() + i)
      const dateStr = date.toISOString().split('T')[0]
      const dateObj = new Date(date)
      dateObj.setHours(0, 0, 0, 0)

      const dayItems = filteredItems.filter((item) => {
        if (!item.planned_date) return false
        const plannedDate = new Date(item.planned_date)
        plannedDate.setHours(0, 0, 0, 0)
        return plannedDate.getTime() === dateObj.getTime()
      })

      days.push({
        date: dateObj,
        items: dayItems,
        isCurrentMonth: date.getMonth() === month,
        isToday: dateObj.getTime() === today.getTime(),
      })
    }

    return days
  }, [currentMonth, filteredItems])

  // Get unplanned items (items without planned_date) with filtering
  // Show ALL unplanned items regardless of itinerary, but respect the filter dropdowns
  // Apply all active filters with AND logic (items must match all active filter types)
  const unplannedItems = useMemo(() => {
    // Use all items, not filteredItems, so we show all unplanned items regardless of itinerary
    let unplanned = items.filter((item) => !item.planned_date)
    
    // Apply location filter (if any locations selected)
    if (unplannedLocationFilters.length > 0) {
      unplanned = unplanned.filter((item) => {
        const itemLocations = [
          item.location_city?.toLowerCase(),
          item.location_country?.toLowerCase(),
          item.place_name?.toLowerCase(),
          item.formatted_address?.toLowerCase(),
        ].filter(Boolean)
        
        return unplannedLocationFilters.some((filterValue) => {
          const filterLower = filterValue.toLowerCase()
          return itemLocations.some((loc) => loc && (loc === filterLower || loc.includes(filterLower)))
        })
      })
    }
    
    // Apply category filter (if any categories selected)
    if (unplannedCategoryFilters.length > 0) {
      unplanned = unplanned.filter((item) => {
        if (!item.category) return false
        const category = item.category // Store in local variable for type narrowing
        try {
          const categories = JSON.parse(category)
          const categoryArray = Array.isArray(categories) ? categories : [categories]
          const itemCategories = categoryArray.map((cat: string) => cat.toLowerCase())
          return unplannedCategoryFilters.some((filterValue) =>
            itemCategories.includes(filterValue.toLowerCase())
          )
        } catch {
          return unplannedCategoryFilters.some((filterValue) =>
            category.toLowerCase() === filterValue.toLowerCase()
          )
        }
      })
    }
    
    return unplanned
  }, [items, unplannedLocationFilters, unplannedCategoryFilters])

  // Extract unique filter values from ALL unplanned items (not just current itinerary)
  const filterOptions = useMemo(() => {
    const locations = new Set<string>()
    const categories = new Set<string>()
    
    items
      .filter((item) => !item.planned_date)
      .forEach((item) => {
        if (item.location_city) locations.add(item.location_city)
        if (item.location_country) locations.add(item.location_country)
        if (item.place_name) locations.add(item.place_name)
        
        if (item.category) {
          try {
            const cats = JSON.parse(item.category)
            const catArray = Array.isArray(cats) ? cats : [cats]
            catArray.forEach((cat: string) => categories.add(cat))
          } catch {
            categories.add(item.category)
          }
        }
      })
    
    return {
      locations: Array.from(locations).sort(),
      categories: Array.from(categories).sort(),
    }
  }, [items])

  const handleDragStart = (event: DragStartEvent) => {
    // Calendar tab owns its own DnD context for day planning
    if (tripContentView === 'calendar') return
    const { active } = event
    setActiveId(active.id as string)
    const item = items.find((i) => i.id === active.id)
    setDraggedItem(item || null)
  }

  // Assign date to item (used for both drag-and-drop and tap-based selection)
  // If an itinerary is selected, also assign the item to that itinerary
  // When assigning a date: set status to "Planned"
  // When removing date: set status to "To plan"
  const assignDateToItem = async (itemId: string, dateStr: string | null) => {
    try {
      // Parse current status from item
      const item = items.find(i => i.id === itemId)
      let currentStatuses: string[] = []
      if (item?.status) {
        try {
          const parsed = JSON.parse(item.status)
          currentStatuses = Array.isArray(parsed) ? parsed : [parsed]
        } catch {
          currentStatuses = [item.status]
        }
      }

      // Update status based on date assignment
      let newStatuses: string[] = []
      if (dateStr) {
        // Assigning date: set status to "Planned"
        // Remove "To plan" if present, add "Planned" if not present
        newStatuses = currentStatuses.filter(s => s !== 'To plan')
        if (!newStatuses.includes('Planned')) {
          newStatuses.push('Planned')
        }
      } else {
        // Removing date: revert to "To plan"
        // Remove "Planned" if present, add "To plan" if not present
        newStatuses = currentStatuses.filter(s => s !== 'Planned')
        if (!newStatuses.includes('To plan')) {
          newStatuses.push('To plan')
        }
      }

      const updateData: { 
        planned_date: string | null
        itinerary_id?: string | null
        trip_position?: number | null
        status?: string | null
      } = {
        planned_date: dateStr,
        status: newStatuses.length > 0 ? JSON.stringify(newStatuses) : null,
      }

      if (selectedItineraryId && dateStr) {
        updateData.itinerary_id = selectedItineraryId
        const inTrip = filteredItems.filter((i) => i.itinerary_id === selectedItineraryId && i.id !== itemId)
        updateData.trip_position = inTrip.length
      } else if (!dateStr) {
        updateData.itinerary_id = null
        updateData.trip_position = null
      }

      const { error } = await supabase
        .from('saved_items')
        .update(updateData)
        .eq('id', itemId)

      if (error) throw error

      // Optimistic update
      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? {
                ...it,
                planned_date: dateStr,
                status: updateData.status || null,
                itinerary_id: updateData.itinerary_id ?? it.itinerary_id,
                trip_position: updateData.trip_position ?? it.trip_position,
              }
            : it
        )
      )
    } catch (error) {
      console.error('Error updating planned date:', error)
      loadItems() // Reload on error
    }
  }

  // Reorder trip places: update trip_position for affected items
  const reorderTripPlaces = async (itemId: string, newIndex: number) => {
    if (!selectedItineraryId || newIndex < 0) return
    const ordered = tripPlacesOrdered
    const oldIndex = ordered.findIndex((i) => i.id === itemId)
    if (oldIndex === -1 || oldIndex === newIndex) return

    const reordered = [...ordered]
    const [removed] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, removed)

    // Optimistic update
    setItems((prev) =>
      prev.map((it) => {
        const pos = reordered.findIndex((r) => r.id === it.id)
        if (pos === -1) return it
        return { ...it, trip_position: pos }
      })
    )

    try {
      for (let i = 0; i < reordered.length; i++) {
        await supabase
          .from('saved_items')
          .update({ trip_position: i })
          .eq('id', reordered[i].id)
      }
    } catch (err) {
      console.error('Error reordering trip places:', err)
      loadItems()
    }
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    setDraggedItem(null)

    // Calendar tab owns its own DnD context for day planning
    if (tripContentView === 'calendar') return

    if (!over) return

    const itemId = active.id as string
    const overId = over.id as string

    // Trip moodboard: reorder by dropping on another place or on the moodboard drop zone
    if (selectedItineraryId) {
      if (overId === 'moodboard') {
        // Dropped on the board (end of list)
        await reorderTripPlaces(itemId, tripPlacesOrdered.length - 1)
        return
      }
      const newIndex = tripPlacesOrdered.findIndex((i) => i.id === overId)
      if (newIndex !== -1) {
        await reorderTripPlaces(itemId, newIndex)
      }
      return
    }

    // Legacy: date assignment (kept for any remaining flows; can be removed if unused)
    if (overId === 'unplanned') {
      await assignDateToItem(itemId, null)
      return
    }
    if (typeof overId === 'string' && overId.startsWith('date-')) {
      const dateStr = overId.replace('date-', '')
      await assignDateToItem(itemId, dateStr)
    }
  }

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]

  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentMonth((prev) => {
      const newDate = new Date(prev)
      if (direction === 'prev') {
        newDate.setMonth(prev.getMonth() - 1)
      } else {
        newDate.setMonth(prev.getMonth() + 1)
      }
      return newDate
    })
  }

  const goToToday = () => {
    setCurrentMonth(new Date())
  }

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(event.target as Node)) {
        setShowLocationDropdown(false)
      }
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
        setShowCategoryDropdown(false)
      }
    }

    if (showLocationDropdown || showCategoryDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showLocationDropdown, showCategoryDropdown])

  const hasPlacesNoTrips = !loading && items.length > 0 && itineraries.length === 0
  const hasNothingYet = !loading && items.length === 0 && itineraries.length === 0

  const filteredItineraries = useMemo(
    () => itineraries.filter((t) => matchesTripFilter(t, tripBoardFilter, user?.id)),
    [itineraries, tripBoardFilter, user?.id]
  )

  return (
    <div className="min-h-screen bg-[color:var(--bg-subtle)]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-12 pb-24 md:pb-12">
        {/* Empty state: user has places but no trips */}
        {hasPlacesNoTrips && (
          <div className="max-w-xl mx-auto text-center py-14 md:py-20">
            <h2 className="text-2xl md:text-3xl font-medium text-charcoal mb-3 leading-tight tracking-[-0.02em]">
              Start shaping your next trip.
            </h2>
            <p className="text-base text-secondary mb-8 leading-relaxed">
              Group your saved places into a trip. You can add dates later.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateItineraryModal(true)}
              className="inline-block bg-accent text-white px-8 py-3 rounded-full font-medium hover:bg-accent-hover shadow-soft transition-colors duration-fast"
            >
              Create your first trip
            </button>
            <div className="mt-4">
              <Link href="/collections" className="text-sm font-medium text-accent hover:underline">
                Or start from a ready-made board
              </Link>
            </div>
          </div>
        )}

        {/* Empty state: no places and no trips */}
        {hasNothingYet && (
          <div className="max-w-xl mx-auto text-center py-14 md:py-20">
            <h2 className="text-2xl md:text-3xl font-medium text-charcoal mb-3 leading-tight tracking-[-0.02em]">
              Start with somewhere you love.
            </h2>
            <p className="text-base text-secondary mb-8 leading-relaxed">
              Save a place first. Then gather your favourites into a trip.
            </p>
            <Link
              href="/add"
              className="inline-block bg-accent text-white px-8 py-3 rounded-full font-medium hover:bg-accent-hover shadow-soft transition-colors duration-fast"
            >
              Add your first place
            </Link>
            <div className="mt-4">
              <Link href="/collections" className="text-sm font-medium text-accent hover:underline">
                Browse ready-made boards
              </Link>
            </div>
          </div>
        )}

        {/* Landing intro when browsing all trips */}
        {!hasPlacesNoTrips && selectedItineraryId === null && itineraries.length > 0 && (
          <div className="mb-6 md:mb-8">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-charcoal">
                  Trips & boards
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-secondary max-w-md leading-relaxed">
                  Organise places into boards for trips, weekends away and someday ideas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateItineraryModal(true)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white shadow-soft hover:bg-accent-hover transition-colors duration-fast"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {(
                [
                  { id: 'all' as const, label: 'All' },
                  { id: 'boards' as const, label: 'Boards' },
                  { id: 'trips' as const, label: 'Trips' },
                  { id: 'shared' as const, label: 'Shared' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setTripBoardFilter(chip.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-fast ${
                    tripBoardFilter === chip.id
                      ? 'bg-accent text-white'
                      : 'bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Trip selector - only when a trip is open */}
        {!hasPlacesNoTrips && selectedItineraryId !== null && (
          <div className="mb-6 md:mb-8">
            {/* Desktop: horizontal pills */}
            <div className="hidden md:flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
                <button
                  type="button"
                  onClick={() => setSelectedItineraryId(null)}
                  className="px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap bg-[color:var(--bg-inset)] text-secondary hover:bg-sky-100 transition-colors duration-fast"
                >
                  All trips
                </button>
                {itineraries.map((itinerary) => (
                  <div key={itinerary.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedItineraryId(itinerary.id)}
                      className={`px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-fast ${
                        selectedItineraryId === itinerary.id
                          ? 'bg-accent text-white shadow-soft'
                          : 'bg-white text-secondary border border-[color:var(--border-subtle)] hover:text-charcoal'
                      }`}
                    >
                      {itinerary.name}
                    </button>
                    {selectedItineraryId === itinerary.id && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            handleShareItinerary()
                          }}
                          disabled={loadingShare}
                          className="p-2 rounded-xl text-secondary hover:bg-[color:var(--bg-inset)] transition-colors relative group disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Share trip"
                        >
                          {loadingShare ? (
                            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                            </svg>
                          )}
                        </button>
                        {itinerary.user_id === user?.id && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              void handlePublishTripBoard()
                            }}
                            disabled={publishingBoard}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors disabled:opacity-50 ${
                              itinerary.published_at
                                ? 'bg-sky-100 text-sky-700'
                                : 'text-secondary hover:bg-[color:var(--bg-inset)]'
                            }`}
                            title={
                              itinerary.published_at
                                ? 'Stop sharing this board'
                                : 'Share board by link'
                            }
                          >
                            {publishingBoard
                              ? '…'
                              : itinerary.published_at
                                ? copied
                                  ? 'Link copied'
                                  : 'Shared'
                                : 'Share board'}
                          </button>
                        )}
                        {itinerary.published_at && boardUrl && (
                          <a
                            href={boardUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-accent hover:underline px-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            View
                          </a>
                        )}
                        {itinerary.user_id === user?.id && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              setShowRemoveItineraryModal(true)
                            }}
                            className="p-2 rounded-xl text-secondary hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="Remove trip"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setShowCreateItineraryModal(true)}
                  className="px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap bg-white text-secondary border border-dashed border-[color:var(--border-default)] hover:border-accent hover:text-accent transition-colors flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Create a plan
                </button>
            </div>

            {selectedItinerary &&
              selectedItinerary.user_id === user?.id &&
              selectedItinerary.published_at && (
                <PublicBoardDirectoryBar
                  itinerary={selectedItinerary}
                  boardUrl={boardUrl}
                  onUpdated={(patch) =>
                    setItineraries((prev) =>
                      prev.map((i) =>
                        i.id === selectedItinerary.id ? { ...i, ...patch } : i
                      )
                    )
                  }
                />
              )}

            {/* Mobile: trip switcher */}
            <div className="md:hidden">
                <button
                  type="button"
                  onClick={() => setTripPickerOpen(true)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 rounded-[22px] bg-white border border-[color:var(--border-subtle)] text-left shadow-soft active:scale-[0.99] transition-transform"
                  aria-expanded={tripPickerOpen}
                  aria-haspopup="listbox"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="flex-shrink-0 w-10 h-10 rounded-xl bg-accent text-white flex items-center justify-center" aria-hidden>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0h.5a2.5 2.5 0 002.5-2.5V3.935M12 12a2 2 0 104 0 2 2 0 00-4 0z" />
                      </svg>
                    </span>
                    <span className="font-semibold text-charcoal truncate">
                      {itineraries.find((i) => i.id === selectedItineraryId)?.name ?? 'Trip'}
                    </span>
                  </span>
                  <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[color:var(--bg-inset)] flex items-center justify-center text-secondary" aria-hidden>
                    <svg className={`w-4 h-4 transition-transform duration-200 ${tripPickerOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </span>
                </button>

                {tripPickerOpen && (
                  <div
                    className="fixed inset-0 z-50 md:hidden"
                    aria-modal="true"
                    role="dialog"
                    aria-label="Choose trip"
                  >
                    <div
                      className="absolute inset-0 bg-indigo-950/48 backdrop-blur-[3px]"
                      onClick={() => setTripPickerOpen(false)}
                      aria-hidden
                    />
                    <div
                      className="absolute bottom-0 left-0 right-0 max-h-[75vh] overflow-y-auto rounded-t-3xl bg-[color:var(--bg-subtle)] shadow-soft-md"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="sticky top-0 pt-4 pb-2 px-4 bg-[color:var(--bg-subtle)] flex justify-center">
                        <span className="w-10 h-1 rounded-full bg-[color:var(--border-default)]" aria-hidden />
                      </div>
                      <div className="px-4 pb-8 space-y-2">
                        <p className="text-xs font-medium text-[color:var(--text-tertiary)] uppercase tracking-[0.11em] px-1 pb-1">
                          Switch trip
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItineraryId(null)
                            setTripPickerOpen(false)
                          }}
                          className="w-full flex items-center gap-4 px-4 py-4 rounded-[22px] text-left font-medium bg-white border border-[color:var(--border-subtle)] text-charcoal active:scale-[0.99] transition-all"
                        >
                          All trips
                        </button>
                        {itineraries.map((itinerary) => {
                          const isSelected = selectedItineraryId === itinerary.id
                          return (
                            <button
                              key={itinerary.id}
                              type="button"
                              onClick={() => {
                                setSelectedItineraryId(itinerary.id)
                                setTripPickerOpen(false)
                              }}
                              className={`w-full flex items-center gap-4 px-4 py-4 rounded-[22px] text-left font-medium transition-all active:scale-[0.99] ${
                                isSelected
                                  ? 'bg-accent text-white shadow-soft'
                                  : 'bg-white border border-[color:var(--border-subtle)] text-charcoal'
                              }`}
                            >
                              <span className="truncate">{itinerary.name}</span>
                            </button>
                          )
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setTripPickerOpen(false)
                            setShowCreateItineraryModal(true)
                          }}
                          className="w-full flex items-center gap-4 px-4 py-4 rounded-[22px] text-left font-medium bg-white border border-dashed border-[color:var(--border-default)] text-secondary"
                        >
                          Create a plan
                        </button>
                      </div>
                    </div>
                  </div>
                )}
            </div>
          </div>
        )}

        {!hasPlacesNoTrips && !hasNothingYet && !selectedItineraryId && (
            /* All trips landing: equal visual grid — outside DndContext so taps stay clean */
            <div className="mb-8 space-y-6">
              {filteredItineraries.length === 0 ? (
                <div className="rounded-[22px] border border-[color:var(--border-subtle)] bg-white px-6 py-12 text-center shadow-soft">
                  <p className="text-secondary">
                    {tripBoardFilter === 'all'
                      ? 'No trips yet. Create one to get started.'
                      : 'Nothing in this filter yet.'}
                  </p>
                  {tripBoardFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setTripBoardFilter('all')}
                      className="mt-3 text-sm font-medium text-accent hover:underline"
                    >
                      Show all
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                    {filteredItineraries.map((itinerary) => (
                      <TripBoardCard
                        key={itinerary.id}
                        itinerary={itinerary}
                        items={items}
                        costLabel={tripCostLabels[itinerary.id]}
                        sharees={collaboratorsByItinerary[itinerary.id] ?? []}
                        onOpen={() => setSelectedItineraryId(itinerary.id)}
                      />
                    ))}
                  </div>

                  {items.some(
                    (i) =>
                      i.latitude != null &&
                      i.longitude != null &&
                      !Number.isNaN(Number(i.latitude))
                  ) && (
                    <section className="pt-2">
                      <div className="mb-3 flex items-baseline justify-between gap-3">
                        <h2 className="text-xs font-medium uppercase tracking-[0.11em] text-[color:var(--text-tertiary)]">
                          Your map
                        </h2>
                        <Link
                          href="/app/map"
                          className="text-sm font-medium text-accent hover:underline"
                        >
                          View on map
                        </Link>
                      </div>
                      <LibraryMapPreview items={items} />
                    </section>
                  )}
                </>
              )}
            </div>
        )}

        {!hasPlacesNoTrips && selectedItineraryId && (
        <>
        {/* Drag and drop — only while a trip board is open */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
            <>
              {/* Trip cover hero: reduced height, image only (title moved below) */}
              {(() => {
                const trip = itineraries.find((t) => t.id === selectedItineraryId)
                if (!trip) return null
                const coverUrl =
                  trip.cover_image_url ||
                  (tripPlacesOrdered[0]?.screenshot_url || tripPlacesOrdered[0]?.thumbnail_url) ||
                  null
                return (
                  <div className="relative -mx-4 sm:-mx-6 md:-mx-8 lg:-mx-12 mb-4 overflow-hidden rounded-2xl">
                    <div className="relative aspect-[21/7.5] min-h-[96px] md:min-h-[104px] bg-gray-100">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt=""
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-gray-200 to-gray-300" />
                      )}
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent"
                        aria-hidden
                      />
                      {trip.user_id === user?.id && (
                        <div className="absolute top-3 right-3">
                          <input
                            ref={coverInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleCoverUpload}
                          />
                          <button
                            type="button"
                            onClick={() => coverInputRef.current?.click()}
                            disabled={uploadingCover}
                            className="p-2 rounded-lg bg-black/30 hover:bg-black/40 text-white backdrop-blur-sm transition-colors disabled:opacity-50"
                            title="Change cover"
                            aria-label="Change cover"
                          >
                            {uploadingCover ? (
                              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })()}
              {/* Title + Date: below hero, editorial hierarchy */}
              {selectedItineraryId && (() => {
                const trip = itineraries.find((t) => t.id === selectedItineraryId)
                if (!trip) return null
                const canEditDates = trip.user_id === user?.id
                const hasDates = trip.start_date || trip.end_date

                if (editingTripDates && canEditDates) {
                  return (
                    <div className="mb-6">
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <h2 className="text-2xl md:text-3xl font-semibold text-[#36454F] flex-1 min-w-0">{trip.name}</h2>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => handleShareItinerary()}
                            disabled={loadingShare}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border-subtle)] bg-white px-3.5 py-2 text-sm font-medium text-charcoal shadow-soft hover:bg-[color:var(--bg-inset)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Share trip"
                            aria-label="Share trip"
                          >
                            {loadingShare ? (
                              <svg className="w-4 h-4 animate-spin" aria-hidden fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" aria-hidden fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                              </svg>
                            )}
                            Share
                          </button>
                          {trip.user_id === user?.id && (
                            <button
                              type="button"
                              onClick={() => setShowRemoveItineraryModal(true)}
                              className="p-2 rounded-xl text-[#6b7280] hover:bg-red-50 hover:text-red-600 transition-colors"
                              title="Remove trip"
                              aria-label="Remove trip"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-sm">
                        <input
                          type="date"
                          value={editTripStart}
                          onChange={(e) => {
                            setEditTripStart(e.target.value)
                            setTripDateError(null)
                          }}
                          className="px-2 py-1 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-sky-400/20 focus:border-gray-400"
                        />
                        <span className="text-gray-400">–</span>
                        <input
                          type="date"
                          value={editTripEnd}
                          onChange={(e) => {
                            setEditTripEnd(e.target.value)
                            setTripDateError(null)
                          }}
                          className="px-2 py-1 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-sky-400/20 focus:border-gray-400"
                        />
                        <button
                          type="button"
                          onClick={saveTripDates}
                          disabled={savingTripDates}
                          className="text-sm font-medium text-gray-700 hover:text-gray-900"
                        >
                          {savingTripDates ? 'Saving…' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTripDates(false)
                            setTripDateError(null)
                            setEditTripStart(trip.start_date || '')
                            setEditTripEnd(trip.end_date || '')
                          }}
                          className="text-sm text-gray-500 hover:text-gray-700"
                        >
                          Cancel
                        </button>
                      </div>
                      {tripDateError && (
                        <p className="mt-2 text-sm text-gray-600">{tripDateError}</p>
                      )}
                    </div>
                  )
                }

                return (
                  <div className="mb-6">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-2xl md:text-3xl font-semibold text-[#36454F] flex-1 min-w-0">{trip.name}</h2>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {(collaboratorsByItinerary[trip.id] ?? []).length > 0 ? (
                          <ShareeAvatars people={collaboratorsByItinerary[trip.id] ?? []} max={4} />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleShareItinerary()}
                          disabled={loadingShare}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border-subtle)] bg-white px-3.5 py-2 text-sm font-medium text-charcoal shadow-soft hover:bg-[color:var(--bg-inset)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Share trip"
                          aria-label="Share trip"
                        >
                          {loadingShare ? (
                            <svg className="w-4 h-4 animate-spin" aria-hidden fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" aria-hidden fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                            </svg>
                          )}
                          Share
                        </button>
                        {trip.user_id === user?.id && (
                          <button
                            type="button"
                            onClick={() => setShowRemoveItineraryModal(true)}
                            className="p-2 rounded-xl text-[#6b7280] hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="Remove trip"
                            aria-label="Remove trip"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                    {hasDates ? (
                      canEditDates ? (
                        <button
                          type="button"
                          onClick={() => (setEditingTripDates(true), setEditTripStart(trip.start_date || ''), setEditTripEnd(trip.end_date || ''))}
                          className="mt-1 text-sm text-gray-500 hover:text-gray-700 transition-colors block text-left"
                        >
                          {trip.start_date && new Date(trip.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          {trip.start_date && trip.end_date && ' – '}
                          {trip.end_date && new Date(trip.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </button>
                      ) : (
                        <p className="mt-1 text-sm text-gray-500">
                          {trip.start_date && new Date(trip.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          {trip.start_date && trip.end_date && ' – '}
                          {trip.end_date && new Date(trip.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      )
                    ) : canEditDates ? (
                      <button
                        type="button"
                        onClick={() => { setEditingTripDates(true); setEditTripStart(''); setEditTripEnd('') }}
                        className="mt-1 text-sm text-gray-400 hover:text-gray-600 transition-colors underline underline-offset-2"
                      >
                        Set trip dates
                      </button>
                    ) : null}
                  </div>
                )
              })()}

              {planTogetherEligible && planTogetherTripId === selectedItineraryId && (
                <div className="mb-4 flex items-start gap-3 rounded-[22px] border border-[color:var(--border-subtle)] bg-white px-4 py-3 shadow-soft">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-charcoal">Plan this with someone</p>
                      <p className="text-xs text-secondary">Invite a friend to add places and plan together.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        dismissPlanTogether()
                        void handleShareItinerary('collaborate')
                      }}
                      className="rounded-full border border-[color:var(--border-subtle)] bg-[color:var(--bg-inset)] px-3.5 py-1.5 text-xs font-medium text-accent hover:opacity-80 transition-opacity"
                    >
                      Invite someone
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={dismissPlanTogether}
                    aria-label="Dismiss"
                    className="-mr-1 shrink-0 px-1 text-lg leading-none text-secondary hover:text-charcoal"
                  >
                    ×
                  </button>
                </div>
              )}

              {selectedItineraryId && (
                <TripCostSummary
                  places={tripPlacesOrdered}
                  profile={costData.profile}
                  profileChecked={costData.profileChecked}
                  scenarios={costData.scenarios}
                  onScenarioSaved={costData.upsertScenario}
                  itineraryId={selectedItineraryId}
                />
              )}

              {/* Trip Notes and Comments - side-by-side on desktop, stacked on mobile, collapsed if empty */}
              {selectedItineraryId && (() => {
                const trip = itineraries.find((t) => t.id === selectedItineraryId)
                const canEditNotes = trip?.user_id === user?.id
                const hasNotes = !!(trip?.notes && trip.notes.trim())
                const showTripNotes = canEditNotes || hasNotes
                return (
                <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {showTripNotes ? (
                      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                        <button
                          onClick={() => setTripNotesOpen(!tripNotesOpen)}
                          className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50 transition-colors text-left"
                        >
                          <h3 className="text-sm font-semibold text-gray-900">Trip notes</h3>
                          <svg
                            className={`w-5 h-5 text-gray-500 transition-transform ${tripNotesOpen ? 'rotate-180' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                        {tripNotesOpen && (
                          <div className="border-t border-gray-200 p-4">
                            <textarea
                              value={tripNotesValue}
                              onChange={(e) => setTripNotesValue(e.target.value)}
                              onBlur={() => saveTripNotes(tripNotesValue)}
                              placeholder="Add notes about this trip..."
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent resize-none"
                            />
                            {savingTripNotes && <p className="text-xs text-gray-500 mt-2">Saving…</p>}
                          </div>
                        )}
                      </div>
                    ) : null}
                  <div className={`bg-white rounded-xl border border-gray-200 overflow-hidden ${!showTripNotes ? 'md:col-span-2' : ''}`}>
                    <button
                      onClick={() => setCommentsOpen(!commentsOpen)}
                      className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50 transition-colors text-left"
                    >
                      <h3 className="text-sm font-semibold text-gray-900">Comments</h3>
                      {itineraryComments.length > 0 && (
                        <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                          {itineraryComments.length}
                        </span>
                      )}
                      <svg
                        className={`w-5 h-5 text-gray-500 transition-transform ${commentsOpen ? 'rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {commentsOpen && (
                      <div className="border-t border-gray-200 p-4 space-y-3">
                        <div className="space-y-2 max-h-40 overflow-y-auto">
                          {itineraryComments.length === 0 ? (
                            <p className="text-sm text-gray-500">No comments yet.</p>
                          ) : (
                            itineraryComments.map((c) => (
                              <div key={c.id} className="text-sm">
                                <span className="font-medium text-gray-900">{c.author_name}</span>
                                <span className="text-gray-500 text-xs ml-2">
                                  {new Date(c.created_at).toLocaleString()}
                                </span>
                                <p className="text-gray-700 mt-0.5">{c.body}</p>
                              </div>
                            ))
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newCommentBody}
                            onChange={(e) => setNewCommentBody(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && postComment()}
                            placeholder="Add a comment..."
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                          />
                          <button
                            type="button"
                            onClick={postComment}
                            disabled={postingComment || !newCommentBody.trim()}
                            className="px-4 py-2 bg-accent text-white rounded-full text-sm font-medium hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {postingComment ? 'Sending…' : 'Send'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                )
              })()}

              {/* Board / Calendar / Videos tabs - when a trip is selected */}
              <div className="mb-4 flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setTripContentView('board')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    tripContentView === 'board'
                      ? 'bg-accent text-white'
                      : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => setTripContentView('calendar')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    tripContentView === 'calendar'
                      ? 'bg-accent text-white'
                      : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Calendar
                </button>
                <button
                  type="button"
                  onClick={() => setTripContentView('videos')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    tripContentView === 'videos'
                      ? 'bg-accent text-white'
                      : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {isMobile ? 'Video feed' : 'Videos'}
                </button>
              </div>

              {tripContentView === 'videos' ? (
                <VideoFeed
                  items={tripPlacesOrdered}
                  onSelectItem={setSelectedItem}
                  videoOnly={isMobile}
                  autoOpenFullScreen={isMobile}
                />
              ) : tripContentView === 'calendar' && selectedItinerary ? (
                <TripPlanView
                  trip={selectedItinerary}
                  places={tripPlacesOrdered}
                  setItems={setItems}
                  onSelectItem={setSelectedItem}
                  onReload={loadItems}
                  onRequestEditDates={() => {
                    setEditTripStart(selectedItinerary.start_date || '')
                    setEditTripEnd(selectedItinerary.end_date || '')
                    setTripDateError(null)
                    setEditingTripDates(true)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  canEdit={selectedItinerary.user_id === user?.id}
                />
              ) : (
                <>
                  {/* Moodboard - primary visual focus with clean spacing */}
                  {tripPlacesOrdered.length === 0 && (
                    <div className="max-w-xl mx-auto text-center py-14 md:py-20">
                      <h2 className="text-2xl md:text-3xl font-medium text-[#1f2937] mb-3 leading-tight">
                        Start shaping this trip.
                      </h2>
                      <p className="text-base text-[#6b7280] mb-8 leading-relaxed">
                        Add places to build your board.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <Link
                          href={selectedItineraryId ? `/app/add?itinerary_id=${selectedItineraryId}` : '/app/add'}
                          className="inline-block bg-[#1f2937] text-white px-8 py-3 rounded-xl font-medium hover:opacity-90 shadow-[0_2px_8px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] transition-opacity"
                        >
                          Add a place
                        </Link>
                        {selectedItinerary && (
                          <button
                            type="button"
                            onClick={() => setShowAddFromSaved(true)}
                            className="inline-block rounded-xl border border-[color:var(--border-subtle)] bg-white px-6 py-3 font-medium text-charcoal shadow-soft hover:bg-[color:var(--bg-inset)] transition-colors"
                          >
                            Add from saved
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {tripPlacesOrdered.length > 0 && (
                    <div className="mt-8">
                      <TripBoardMap key={selectedItineraryId} places={boardOrder} />
                      {/* Sort and Group toolbar */}
                      <div className="flex flex-wrap items-center gap-3 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-600">Sort:</span>
                          <select
                            value={boardSort}
                            onChange={(e) => setBoardSort(e.target.value as 'position' | 'title' | 'date-added' | 'category')}
                            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-800 focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                          >
                            <option value="position">Order on board</option>
                            <option value="title">Title A–Z</option>
                            <option value="date-added">Date added</option>
                            <option value="category">Category</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-600">Group:</span>
                          <select
                            value={boardGroupBy}
                            onChange={(e) => setBoardGroupBy(e.target.value as 'none' | 'category' | 'location' | 'liked' | 'planned')}
                            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-800 focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                          >
                            <option value="none">None</option>
                            <option value="category">Category</option>
                            <option value="location">Location</option>
                            <option value="liked">Liked</option>
                            <option value="planned">Planned</option>
                          </select>
                        </div>
                        {selectedItinerary && (
                          <button
                            type="button"
                            onClick={() => setShowAddFromSaved(true)}
                            className="rounded-full border border-[color:var(--border-subtle)] bg-white px-3.5 py-1.5 text-sm font-medium text-charcoal hover:bg-[color:var(--bg-inset)] transition-colors sm:ml-auto"
                          >
                            Add from saved
                          </button>
                        )}
                      </div>
                      <MoodboardGrid
                        boardDisplay={boardDisplay}
                        activeId={activeId}
                        draggedItem={draggedItem}
                        onSelect={(item) => setSelectedItem(item)}
                        onToggleIcon={handleToggleIcon}
                        onRemoveFromTrip={handleRemovePlaceFromTrip}
                        onThumbnailPersisted={(itemId, thumbnailUrl) => {
                          setItems((prev) =>
                            prev.map((it) =>
                              it.id === itemId ? { ...it, thumbnail_url: thumbnailUrl } : it
                            )
                          )
                        }}
                        isMobile={isMobile}
                      />
                    </div>
                  )}
                </>
              )}
            </>

          {/* REMOVED: Unplanned section and calendar grid - replaced by trip moodboard / all grid above */}
          {false && (
            <>
            <div className="mb-4 flex items-center gap-3 flex-wrap">
              {/* Location Filter Dropdown */}
              {filterOptions.locations.length > 0 && (
                <div className="relative" ref={locationDropdownRef}>
                  <button
                    onClick={() => {
                      setShowLocationDropdown(!showLocationDropdown)
                      setShowCategoryDropdown(false)
                    }}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <span>Location</span>
                    {unplannedLocationFilters.length > 0 && (
                      <span className="px-1.5 py-0.5 text-xs font-medium bg-accent text-white rounded-full">
                        {unplannedLocationFilters.length}
                      </span>
                    )}
                    <svg 
                      className={`w-4 h-4 transition-transform ${showLocationDropdown ? 'rotate-180' : ''}`}
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  
                  {showLocationDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-gray-300 rounded-lg shadow-lg z-40">
                      <div className="p-2 border-b border-gray-200">
                        <input
                          type="text"
                          value={locationSearch}
                          onChange={(e) => setLocationSearch(e.target.value)}
                          placeholder="Search locations..."
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                          autoFocus
                        />
                      </div>
                      <div className="max-h-64 overflow-y-auto p-2">
                        <button
                          onClick={() => {
                            setUnplannedLocationFilters([])
                            setLocationSearch('')
                          }}
                          className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${
                            unplannedLocationFilters.length === 0
                              ? 'bg-accent text-white'
                              : 'hover:bg-gray-100 text-gray-700'
                          }`}
                        >
                          All Locations
                        </button>
                        {filterOptions.locations
                          .filter((loc) => 
                            loc.toLowerCase().includes(locationSearch.toLowerCase())
                          )
                          .map((option) => {
                            const isSelected = unplannedLocationFilters.includes(option)
                            return (
                              <button
                                key={option}
                                onClick={() => {
                                  if (isSelected) {
                                    setUnplannedLocationFilters(unplannedLocationFilters.filter(v => v !== option))
                                  } else {
                                    setUnplannedLocationFilters([...unplannedLocationFilters, option])
                                  }
                                }}
                                className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors flex items-center gap-2 ${
                                  isSelected
                                    ? 'bg-accent text-white'
                                    : 'hover:bg-gray-100 text-gray-700'
                                }`}
                              >
                                <svg
                                  className={`w-4 h-4 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M5 13l4 4L19 7"
                                  />
                                </svg>
                                {option}
                              </button>
                            )
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Category Filter Dropdown */}
              {filterOptions.categories.length > 0 && (
                <div className="relative" ref={categoryDropdownRef}>
                  <button
                    onClick={() => {
                      setShowCategoryDropdown(!showCategoryDropdown)
                      setShowLocationDropdown(false)
                    }}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <span>Category</span>
                    {unplannedCategoryFilters.length > 0 && (
                      <span className="px-1.5 py-0.5 text-xs font-medium bg-accent text-white rounded-full">
                        {unplannedCategoryFilters.length}
                      </span>
                    )}
                    <svg 
                      className={`w-4 h-4 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`}
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  
                  {showCategoryDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-gray-300 rounded-lg shadow-lg z-40">
                      <div className="p-2 border-b border-gray-200">
                        <input
                          type="text"
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          placeholder="Search categories..."
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                          autoFocus
                        />
                      </div>
                      <div className="max-h-64 overflow-y-auto p-2">
                        <button
                          onClick={() => {
                            setUnplannedCategoryFilters([])
                            setCategorySearch('')
                          }}
                          className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${
                            unplannedCategoryFilters.length === 0
                              ? 'bg-accent text-white'
                              : 'hover:bg-gray-100 text-gray-700'
                          }`}
                        >
                          All Categories
                        </button>
                        {filterOptions.categories
                          .filter((cat) => 
                            cat.toLowerCase().includes(categorySearch.toLowerCase())
                          )
                          .map((option) => {
                            const isSelected = unplannedCategoryFilters.includes(option)
                            return (
                              <button
                                key={option}
                                onClick={() => {
                                  if (isSelected) {
                                    setUnplannedCategoryFilters(unplannedCategoryFilters.filter(v => v !== option))
                                  } else {
                                    setUnplannedCategoryFilters([...unplannedCategoryFilters, option])
                                  }
                                }}
                                className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors flex items-center gap-2 ${
                                  isSelected
                                    ? 'bg-accent text-white'
                                    : 'hover:bg-gray-100 text-gray-700'
                                }`}
                              >
                                <svg
                                  className={`w-4 h-4 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M5 13l4 4L19 7"
                                  />
                                </svg>
                                {option}
                              </button>
                            )
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Selected Filters Display */}
              {(unplannedLocationFilters.length > 0 || unplannedCategoryFilters.length > 0) && (
                <div className="flex items-center gap-2 flex-wrap">
                  {unplannedLocationFilters.map((loc) => (
                    <span
                      key={loc}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-accent text-white rounded-full"
                    >
                      {loc}
                      <button
                        onClick={() => setUnplannedLocationFilters(unplannedLocationFilters.filter(l => l !== loc))}
                        className="hover:text-gray-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {unplannedCategoryFilters.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-accent text-white rounded-full"
                    >
                      {cat}
                      <button
                        onClick={() => setUnplannedCategoryFilters(unplannedCategoryFilters.filter(c => c !== cat))}
                        className="hover:text-gray-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <button
                    onClick={() => {
                      setUnplannedLocationFilters([])
                      setUnplannedCategoryFilters([])
                    }}
                    className="text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>
            
            {/* Unplanned Items Display - Hidden on mobile when collapsed */}
            {(!isMobile || isUnplannedExpanded) && (
              <>
                {unplannedItems.length > 0 ? (
                  <UnplannedDropZone viewMode={unplannedViewMode}>
                    {unplannedViewMode === 'list' ? (
                      <div className="space-y-2">
                        {unplannedItems.map((item) => (
                          <PlaceListItem
                            key={item.id}
                            item={item}
                            isDragging={activeId === item.id}
                            onSelect={() => setSelectedItem(item)}
                            onAssignDate={undefined}
                            isMobile={isMobile}
                          />
                        ))}
                      </div>
                    ) : (
                      unplannedItems.map((item) => (
                        <PlaceCard
                          key={item.id}
                          item={item}
                          isDragging={activeId === item.id}
                          onSelect={() => setSelectedItem(item)}
                          onAssignDate={undefined}
                          isMobile={isMobile}
                        />
                      ))
                    )}
                  </UnplannedDropZone>
                ) : (
                  <div className="p-8 border-2 border-dashed border-gray-300 rounded-lg text-center">
                    <p className="text-sm text-gray-600">
                      {(unplannedLocationFilters.length === 0 && unplannedCategoryFilters.length === 0)
                        ? 'No unplanned places. All places are scheduled!'
                        : 'No items match the selected filters'}
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}

          {/* Drag Overlay - matches MoodboardCard styling */}
          <DragOverlay>
            {draggedItem ? (
              <div className="w-44 bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xl opacity-95 cursor-grabbing flex flex-col">
                <div className="aspect-[4/5] relative bg-gray-100">
                  {draggedItem.screenshot_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={draggedItem.screenshot_url}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : draggedItem.thumbnail_url &&
                    !getProxiedImageUrl(draggedItem.thumbnail_url)?.startsWith('/api/image-proxy') ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={getProxiedImageUrl(draggedItem.thumbnail_url) || draggedItem.thumbnail_url}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0">
                      <EmbedPreview
                        url={draggedItem.url}
                        thumbnailUrl={null}
                        platform={draggedItem.platform}
                        displayTitle={displayExperienceTitle(draggedItem)}
                      />
                    </div>
                  )}
                </div>
                <div className="px-3 py-2 border-t border-gray-100 flex-shrink-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {displayExperienceTitle(draggedItem)}
                  </p>
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        </>
        )}

        {/* Place Detail Drawer */}
        {selectedItem && (
          <PlaceDetailDrawer
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            tripPlacesRemaining={tripPlacesOrdered.filter((p) => p.id !== selectedItem.id)}
            onItemUpdate={(updated) => {
              setItems((prev) => {
                const next = prev.map((i) => (i.id === updated.id ? { ...i, ...updated } : i))
                // After leaving a trip, keep remaining board order contiguous.
                if (updated.itinerary_id == null && selectedItem.itinerary_id) {
                  const remaining = next
                    .filter((i) => i.itinerary_id === selectedItem.itinerary_id)
                    .sort((a, b) => (a.trip_position ?? 1e9) - (b.trip_position ?? 1e9))
                  return next.map((i) => {
                    const pos = remaining.findIndex((r) => r.id === i.id)
                    return pos === -1 ? i : { ...i, trip_position: pos }
                  })
                }
                return next
              })
              setSelectedItem((prev) => (prev?.id === updated.id ? { ...prev, ...updated } : prev))
            }}
            isMobile={isMobile}
          />
        )}

        <CreateItineraryModal
          isOpen={showCreateItineraryModal}
          name={newItineraryName}
          onNameChange={setNewItineraryName}
          creating={creatingItinerary}
          onCreate={handleCreateItinerary}
          onClose={() => {
            setShowCreateItineraryModal(false)
            setNewItineraryName('')
          }}
        />

        {showAddFromSaved && selectedItinerary && user && (
          <AddFromSavedModal
            key={selectedItinerary.id}
            trip={selectedItinerary}
            userId={user.id}
            items={items}
            itineraries={itineraries}
            onConfirm={handleAddFromSaved}
            onClose={() => setShowAddFromSaved(false)}
          />
        )}

        {/* Share trip modal */}
        {showShareModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-trip-title"
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowShareModal(false)
                setShareStep('choose')
                setInviteEmail('')
                setInviteName('')
                setInviteNote('')
                setInviteError(null)
                setInviteSent(false)
              }
            }}
          >
            <div className="bg-white rounded-2xl max-w-md w-full max-h-[min(90dvh,100%)] overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6 shadow-xl">
              <div className="sticky top-0 z-10 -mx-5 mb-2 flex items-center justify-between bg-white px-5 pb-3 pt-5 sm:-mx-6 sm:px-6">
                <h2 id="share-trip-title" className="text-xl font-semibold text-gray-900">Share trip</h2>
                <button
                  onClick={() => {
                    setShowShareModal(false)
                    setShareStep('choose')
                    setInviteEmail('')
                    setInviteName('')
                    setInviteNote('')
                    setInviteError(null)
                    setInviteSent(false)
                  }}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                  aria-label="Close"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <div className="space-y-4">
                {shareStep === 'choose' ? (
                  <>
                    <p className="text-sm text-gray-700 mb-3">How do you want to share?</p>
                    <div className="space-y-2">
                      <label className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 has-[:checked]:border-gray-900 has-[:checked]:bg-gray-50">
                        <input
                          type="radio"
                          name="shareType"
                          checked={shareType === 'collaborate'}
                          onChange={() => setShareType('collaborate')}
                          className="mt-1 text-gray-900 focus:ring-sky-400"
                        />
                        <div>
                          <span className="font-medium text-gray-900">Collaborate</span>
                          <p className="text-xs text-gray-600 mt-0.5">Work on the same trip together. They&apos;ll see it in their Trips and you&apos;ll see who it&apos;s shared with.</p>
                        </div>
                      </label>
                      <label className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 has-[:checked]:border-gray-900 has-[:checked]:bg-gray-50">
                        <input
                          type="radio"
                          name="shareType"
                          checked={shareType === 'copy'}
                          onChange={() => setShareType('copy')}
                          className="mt-1 text-gray-900 focus:ring-sky-400"
                        />
                        <div>
                          <span className="font-medium text-gray-900">Send a copy</span>
                          <p className="text-xs text-gray-600 mt-0.5">They get their own copy and can add it to their account from the link.</p>
                        </div>
                      </label>
                    </div>
                    <button
                      onClick={handleShareContinue}
                      disabled={loadingShare}
                      className="w-full px-4 py-2 bg-accent text-white rounded-full font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {loadingShare ? (
                        <>
                          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Generating link...
                        </>
                      ) : (
                        'Continue'
                      )}
                    </button>
                    {selectedItinerary && selectedItinerary.user_id === user?.id && (
                      <div className="border-t border-[color:var(--border-subtle)] pt-4 space-y-3">
                        {selectedItinerary.published_at ? (
                          <>
                            <div>
                              <p className="text-sm font-medium text-charcoal">Public board</p>
                              <p className="mt-0.5 text-xs text-secondary">Anyone with this link can see your board.</p>
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={boardUrl || ''}
                                readOnly
                                aria-label="Public board link"
                                onClick={(e) => e.currentTarget.select()}
                                className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
                              />
                              <button
                                type="button"
                                onClick={() => boardUrl && void copyToClipboard(boardUrl)}
                                disabled={!boardUrl}
                                className="shrink-0 px-4 py-2 rounded-full border border-[color:var(--border-subtle)] bg-white text-sm font-medium text-charcoal hover:bg-[color:var(--bg-inset)] transition-colors disabled:opacity-50"
                              >
                                {copied ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              {boardUrl && (
                                <a
                                  href={boardUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sm font-medium text-accent hover:underline"
                                >
                                  Open public board
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => void handlePublishTripBoard()}
                                disabled={publishingBoard}
                                className="text-sm text-secondary hover:text-charcoal underline-offset-2 hover:underline disabled:opacity-50"
                              >
                                {publishingBoard ? 'Stopping…' : 'Stop sharing publicly'}
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <p className="text-sm font-medium text-charcoal">Public board</p>
                              <p className="mt-0.5 text-xs text-secondary">
                                Get a link anyone can open to see this board.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handlePublishTripBoard()}
                              disabled={publishingBoard}
                              className="w-full px-4 py-2 rounded-full border border-[color:var(--border-subtle)] bg-white text-sm font-medium text-charcoal hover:bg-[color:var(--bg-inset)] transition-colors disabled:opacity-50"
                            >
                              {publishingBoard ? 'Publishing…' : 'Publish as a public board'}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Share Link
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shareUrl || ''}
                      readOnly
                      className="min-w-0 flex-1 px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                      onClick={(e) => {
                        const target = e.target as HTMLInputElement
                        target.select()
                      }}
                    />
                    <button
                      onClick={handleCopyLink}
                      className="px-4 py-2 bg-accent text-white rounded-full font-medium hover:bg-accent-hover transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={!shareUrl}
                    >
                      {copied ? (
                        <span className="flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Copied!
                        </span>
                      ) : (
                        'Copy'
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-gray-600 mt-2">
                    {shareType === 'collaborate'
                      ? 'Share this link so others can join as collaborators. They\'ll see the trip in their Trips and can edit it.'
                      : 'Anyone with this link can view your trip. They can add a copy to their account.'}
                  </p>
                  {shareType === 'collaborate' && shareCollaborators.length > 0 && (
                    <div className="mt-3 flex items-center gap-2">
                      <ShareeAvatars people={shareCollaborators} max={6} size="md" />
                      <p className="text-xs text-gray-600 min-w-0 truncate">
                        {shareCollaborators
                          .map((c) => c.full_name || c.invited_email || 'Someone')
                          .join(', ')}
                      </p>
                    </div>
                  )}
                  <label className="mt-4 flex items-start gap-3 rounded-lg border border-gray-200 p-3 cursor-pointer hover:bg-gray-50">
                    <input
                      type="checkbox"
                      className="mt-1 text-gray-900 focus:ring-sky-400"
                      checked={shareCostsVisible}
                      disabled={savingShareCosts || !selectedItineraryId}
                      onChange={async (e) => {
                        const next = e.target.checked
                        if (!selectedItineraryId) return
                        setShareCostsVisible(next)
                        setSavingShareCosts(true)
                        try {
                          const { data: { session } } = await supabase.auth.getSession()
                          const headers: HeadersInit = { 'Content-Type': 'application/json' }
                          if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
                          const res = await fetch(`/api/itinerary/${selectedItineraryId}/share-costs`, {
                            method: 'PATCH',
                            credentials: 'include',
                            headers,
                            body: JSON.stringify({ share_costs_visible: next }),
                          })
                          if (!res.ok) {
                            setShareCostsVisible(!next)
                            return
                          }
                          setItineraries((prev) =>
                            prev.map((it) =>
                              it.id === selectedItineraryId ? { ...it, share_costs_visible: next } : it
                            )
                          )
                        } catch {
                          setShareCostsVisible(!next)
                        } finally {
                          setSavingShareCosts(false)
                        }
                      }}
                    />
                    <span>
                      <span className="block text-sm font-medium text-gray-900">Show trip costs on the link</span>
                      <span className="block text-xs text-gray-600 mt-0.5">
                        Off by default. When on, viewers see place estimates only — not your home or vehicle.
                      </span>
                    </span>
                  </label>
                </div>

                {/* Email Invite Section */}
                <div className="pt-4 border-t border-gray-200">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Send Invite via Email
                  </label>
                  <div className="space-y-3">
                    <input
                      type="email"
                      placeholder="friend@example.com"
                      value={inviteEmail}
                      onChange={(e) => {
                        setInviteEmail(e.target.value)
                        setInviteError(null)
                        setInviteSent(false)
                      }}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={sendingInvite || !shareUrl}
                    />
                    <input
                      type="text"
                      placeholder="Recipient name (optional)"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={sendingInvite || !shareUrl}
                    />
                    <textarea
                      placeholder="Add a note to include in the email (optional)"
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                      disabled={sendingInvite || !shareUrl}
                    />
                    <button
                      onClick={async () => {
                        if (!inviteEmail.trim() || !selectedItineraryId || !shareUrl) return

                        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                        if (!emailRegex.test(inviteEmail.trim())) {
                          setInviteError('Please enter a valid email address')
                          return
                        }

                        setSendingInvite(true)
                        setInviteError(null)
                        setInviteSent(false)

                        try {
                          const selectedItinerary = itineraries.find((it) => it.id === selectedItineraryId)
                          const { data: { session } } = await supabase.auth.getSession()
                          const headers: HeadersInit = { 'Content-Type': 'application/json' }
                          if (session?.access_token) {
                            headers['Authorization'] = `Bearer ${session.access_token}`
                          }
                          const response = await fetch('/api/itinerary/invite', {
                            method: 'POST',
                            credentials: 'include',
                            headers,
                            body: JSON.stringify({
                              itinerary_id: selectedItineraryId,
                              recipientEmail: inviteEmail.trim(),
                              recipientName: inviteName.trim() || undefined,
                              itineraryName: selectedItinerary?.name,
                              share_type: shareType,
                              inviteNote: inviteNote.trim() || undefined,
                            }),
                          })

                          const data = await response.json()

                          if (!response.ok) {
                            throw new Error(data.error || 'Failed to send invite')
                          }

                          setInviteSent(true)
                          setInviteEmail('')
                          setInviteName('')
                          setInviteNote('')
                          if (shareType === 'collaborate' && selectedItineraryId) {
                            loadShareCollaborators(selectedItineraryId)
                          }
                        } catch (error: any) {
                          console.error('Error sending invite:', error)
                          setInviteError(error.message || 'Failed to send invite. Please try again.')
                        } finally {
                          setSendingInvite(false)
                        }
                      }}
                      className="w-full px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white rounded-lg font-medium hover:from-blue-700 hover:to-cyan-600 transition-all shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      disabled={sendingInvite || !shareUrl || !inviteEmail.trim()}
                    >
                      {sendingInvite ? (
                        <>
                          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Sending...
                        </>
                      ) : inviteSent ? (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          Invite Sent!
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          Send Invite
                        </>
                      )}
                    </button>
                    {inviteError && (
                      <p className="text-xs text-red-600 mt-1">{inviteError}</p>
                    )}
                    {inviteSent && (
                      <p className="text-xs text-green-600 mt-1">Invite email sent successfully! 🎉</p>
                    )}
                  </div>
                </div>
                
                {/* Native Share Button for Mobile */}
                {typeof navigator !== 'undefined' && navigator.share && shareUrl && (
                  <button
                    onClick={async () => {
                      try {
                        await navigator.share({
title: 'Shared trip',
          text: 'Check out this trip',
                          url: shareUrl,
                        })
                      } catch (error: any) {
                        // User cancelled or error occurred
                        if (error.name !== 'AbortError') {
                          console.error('Error sharing:', error)
                        }
                      }
                    }}
                    className="w-full px-4 py-2 bg-accent text-white rounded-full font-medium hover:bg-accent-hover transition-colors flex items-center justify-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                    </svg>
                    Share via...
                  </button>
                )}
                
                <div className="flex gap-3 pt-2 border-t border-gray-200">
                  <button
                    onClick={handleRevokeShare}
                    className="flex-1 px-4 py-2 border border-red-300 text-red-700 rounded-lg font-medium hover:bg-red-50 transition-colors"
                  >
                    Revoke Link
                  </button>
                  <button
                    onClick={() => {
                      setShowShareModal(false)
                      setShareStep('choose')
                      setInviteEmail('')
                      setInviteName('')
                      setInviteNote('')
                      setInviteError(null)
                      setInviteSent(false)
                    }}
                    className="px-6 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    Close
                  </button>
                </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Remove trip modal */}
        {showRemoveItineraryModal && selectedItineraryId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Remove trip?</h3>
              <p className="text-sm text-gray-600 mb-6">
                Remove &quot;{itineraries.find((i) => i.id === selectedItineraryId)?.name ?? 'this trip'}&quot;? Places in it will be removed from this trip.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowRemoveItineraryModal(false)}
                  disabled={removingItinerary}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRemoveItinerary}
                  disabled={removingItinerary}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {removingItinerary ? 'Removing…' : 'Remove'}
                </button>
              </div>
            </div>
          </div>
        )}

      </main>
    </div>
  )
}

// Moodboard: masonry grid with draggable cards (title + location only, 16px radius)
type BoardGroup = { label: string; items: SavedItem[] }
type BoardDisplay = { flat: SavedItem[] } | { groups: BoardGroup[] }

interface MoodboardGridProps {
  boardDisplay: BoardDisplay
  activeId: string | null
  draggedItem: SavedItem | null
  onSelect: (item: SavedItem) => void
  onToggleIcon: (item: SavedItem, field: 'liked' | 'planned') => void
  onRemoveFromTrip: (item: SavedItem) => void
  onThumbnailPersisted?: (itemId: string, thumbnailUrl: string) => void
  isMobile: boolean
}

const gridClasses = (isOver: boolean, isMobile: boolean) =>
  `min-h-[200px] rounded-2xl p-4 transition-colors grid gap-3 sm:gap-4 ${isOver ? 'bg-gray-100' : ''} ${
    isMobile ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
  }`

function MoodboardGrid({
  boardDisplay,
  activeId,
  draggedItem,
  onSelect,
  onToggleIcon,
  onRemoveFromTrip,
  onThumbnailPersisted,
  isMobile,
}: MoodboardGridProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'moodboard' })

  if ('flat' in boardDisplay) {
    return (
      <div
        ref={setNodeRef}
        className={gridClasses(isOver, isMobile)}
      >
        {boardDisplay.flat.map((item) => (
          <MoodboardCardWrapper key={item.id} item={item}>
            <MoodboardCard
              item={item}
              isDragging={activeId === item.id}
              onSelect={() => onSelect(item)}
              onToggleIcon={onToggleIcon}
              onRemoveFromTrip={() => onRemoveFromTrip(item)}
              onThumbnailPersisted={onThumbnailPersisted}
              isMobile={isMobile}
            />
          </MoodboardCardWrapper>
        ))}
      </div>
    )
  }

  // Grouped: separate sections with label and extra spacing
  return (
    <div ref={setNodeRef} className="space-y-8">
      {boardDisplay.groups.map((group) => (
        <div key={group.label} className="rounded-2xl border border-gray-200/80 bg-gray-50/50 p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3 sm:mb-4">
            {group.label}
          </h3>
          <div className={gridClasses(false, isMobile)}>
            {group.items.map((item) => (
              <MoodboardCardWrapper key={item.id} item={item}>
                <MoodboardCard
                  item={item}
                  isDragging={activeId === item.id}
                  onSelect={() => onSelect(item)}
                  onToggleIcon={onToggleIcon}
                  onRemoveFromTrip={() => onRemoveFromTrip(item)}
                  onThumbnailPersisted={onThumbnailPersisted}
                  isMobile={isMobile}
                />
              </MoodboardCardWrapper>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function MoodboardCardWrapper({ item, children }: { item: SavedItem; children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: item.id })
  return (
    <div ref={setNodeRef} className="min-w-0">
      {children}
    </div>
  )
}

interface MoodboardCardProps {
  item: SavedItem
  isDragging: boolean
  onSelect: () => void
  onToggleIcon: (item: SavedItem, field: 'liked' | 'planned') => void
  onRemoveFromTrip: () => void
  onThumbnailPersisted?: (itemId: string, thumbnailUrl: string) => void
  isMobile: boolean
}

function MoodboardCard({
  item,
  isDragging,
  onSelect,
  onToggleIcon,
  onRemoveFromTrip,
  onThumbnailPersisted,
  isMobile,
}: MoodboardCardProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: item.id })
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const title = displayExperienceTitle(item)
  const isLiked = item.liked ?? false
  const isPlanned = item.planned ?? false
  const isVisited = item.visited ?? false
  const both = isLiked && isPlanned
  const locationStr = item.formatted_address ||
    (item.location_city && item.location_country ? `${item.location_city}, ${item.location_country}` : item.location_city || item.location_country) || null
  const [thumbFailed, setThumbFailed] = useState(false)

  useEffect(() => {
    setThumbFailed(false)
  }, [item.id, item.thumbnail_url, item.screenshot_url])

  // Signed social CDN links expire. Prefer hosted screenshots / thumbs, then pull a
  // fresh preview and rehost it so the board keeps a durable image.
  const thumbnailIsExpiredCdn = Boolean(
    item.thumbnail_url && getProxiedImageUrl(item.thumbnail_url)?.startsWith('/api/image-proxy')
  )
  const showScreenshot = Boolean(item.screenshot_url)
  const showThumbnail = Boolean(item.thumbnail_url && !thumbnailIsExpiredCdn && !thumbFailed)

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={(e) => { e.stopPropagation(); onSelect() }}
      className={`aspect-[4/5] bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-md hover:border-gray-200 transition-all cursor-pointer flex flex-col min-w-0 ${isDragging ? 'opacity-50' : ''}`}
    >
      <div className="flex-1 min-h-0 relative bg-gray-100 overflow-hidden">
        {showScreenshot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.screenshot_url!}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover"
            loading="lazy"
          />
        ) : showThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getProxiedImageUrl(item.thumbnail_url) || item.thumbnail_url!}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover"
            loading="lazy"
            onError={() => setThumbFailed(true)}
          />
        ) : (
          <div className="absolute inset-0">
            <EmbedPreview
              url={item.url}
              thumbnailUrl={null}
              platform={item.platform}
              displayTitle={title}
              onImageResolved={(imageUrl) => {
                void requestPersistThumbnail(item.id, imageUrl).then((durable) => {
                  if (durable) onThumbnailPersisted?.(item.id, durable)
                })
              }}
            />
          </div>
        )}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onRemoveFromTrip()
          }}
          className="absolute top-2 left-2 z-10 flex items-center justify-center w-6 h-6 rounded-full bg-black/40 text-white hover:bg-black/55 transition-colors duration-200"
          aria-label="Remove from trip"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        {/* Card state icons: planned (tick) and liked (heart) - always visible, subtle when off */}
        <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleIcon(item, 'planned')
            }}
            className={`flex items-center justify-center w-6 h-6 rounded-full text-white transition-transform duration-200 hover:scale-110 active:scale-95 ${
              isPlanned ? 'bg-black/50' : 'bg-black/30 hover:bg-black/40'
            }`}
            aria-label={isPlanned ? 'Remove planned' : 'Mark as planned'}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={isPlanned ? 2.5 : 2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleIcon(item, 'liked')
            }}
            className={`flex items-center justify-center rounded-full text-white transition-transform duration-200 hover:scale-110 active:scale-95 ${
              both ? 'w-5 h-5' : 'w-6 h-6'
            } ${isLiked ? 'bg-black/50' : 'bg-black/30 hover:bg-black/40'}`}
            aria-label={isLiked ? 'Remove liked' : 'Mark as liked'}
          >
            <svg className={both ? 'w-3.5 h-3.5' : 'w-5 h-5'} fill={isLiked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </button>
        </div>
      </div>
      <div className="px-3 py-2 flex-shrink-0 border-t border-gray-100 space-y-0.5">
        <p
          className={`text-sm font-medium truncate ${
            isVisited ? 'text-gray-500 line-through decoration-gray-400' : 'text-gray-900'
          }`}
        >
          {title}
        </p>
        {isVisited ? (
          <span className="text-xs text-orchid-500">Crossed off</span>
        ) : isVideoTypeItem(item) ? (
          <span className="text-xs text-gray-500">{item.platform}</span>
        ) : locationStr ? (
          <p className="text-xs text-gray-500 truncate">{locationStr}</p>
        ) : null}
      </div>
    </div>
  )
}

// Unplanned Drop Zone Component
function UnplannedDropZone({ children, viewMode }: { children: React.ReactNode; viewMode: 'grid' | 'list' }) {
  const { setNodeRef, isOver } = useDroppable({
    id: 'unplanned',
  })

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[100px] p-4 rounded-lg border-2 border-dashed transition-colors ${
        isOver ? 'border-blue-400 bg-blue-50' : 'border-gray-300 bg-gray-50'
      } ${viewMode === 'grid' ? 'flex flex-wrap gap-3' : ''}`}
    >
      {children}
    </div>
  )
}

// Calendar Day Drop Zone Component
function CalendarDayDropZone({
  dateId,
  day,
  children,
}: {
  dateId: string
  day: CalendarDay
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: dateId,
  })

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[80px] md:min-h-[120px] p-1 md:p-2 border-r border-b border-gray-200 transition-colors ${
        day.isCurrentMonth ? 'bg-white' : 'bg-gray-50'
      } ${day.isToday ? 'bg-blue-50' : ''} ${isOver ? 'bg-blue-100 border-blue-300' : ''}`}
    >
      {children}
    </div>
  )
}

// Place Card Component (draggable on desktop, tappable on mobile)
interface PlaceCardProps {
  item: SavedItem
  isDragging: boolean
  compact?: boolean
  overlay?: boolean
  onSelect?: () => void
  onAssignDate?: () => void
  isMobile?: boolean
}

function PlaceCard({ item, isDragging, compact = false, overlay = false, onSelect, onAssignDate, isMobile = false }: PlaceCardProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: item.id,
    // Drag enabled on both desktop and mobile - TouchSensor handles mobile touch
  })

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined

  const displayTitle = item.title || getHostname(item.url)
  const imageUrl = item.screenshot_url || item.thumbnail_url

  // Handle click/tap
  // On mobile: tap shows date picker, drag (hold + move) enables drag-and-drop
  // On desktop: click shows preview, drag enables drag-and-drop
  const handleClick = (e: React.MouseEvent) => {
    // Only handle click if not currently dragging
    if (isDragging) {
      e.stopPropagation()
      return
    }
    
    e.stopPropagation()
    
    // On mobile, tap shows date picker; on desktop, tap shows preview
    if (isMobile && onAssignDate) {
      onAssignDate()
    } else if (onSelect) {
      onSelect()
    }
  }

  if (overlay) {
    // Drag overlay - larger, more visible
    return (
      <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-2 w-48 opacity-90">
        <div className="aspect-video rounded mb-2 overflow-hidden bg-gray-100">
          {item.screenshot_url ? (
            <img
              src={getProxiedImageUrl(item.screenshot_url) || item.screenshot_url}
              alt={displayTitle}
              className="w-full h-full object-cover"
            />
          ) : (
            <LinkPreview
              url={item.url}
              ogImage={item.thumbnail_url}
              screenshotUrl={item.screenshot_url}
              description={item.description}
              platform={item.platform}
              hideLabel={true}
            />
          )}
        </div>
        <p className="text-sm font-medium text-gray-900 line-clamp-2">{displayTitle}</p>
      </div>
    )
  }

  if (compact) {
    // Compact version for calendar cells
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...listeners}
        {...attributes}
        onClick={handleClick}
        className={`bg-white rounded border border-gray-200 p-1.5 cursor-pointer hover:shadow-sm transition-shadow ${
          isDragging ? 'opacity-50' : ''
        }`}
      >
        <div className="aspect-video rounded mb-1 overflow-hidden bg-gray-100">
          {item.screenshot_url ? (
            <img
              src={getProxiedImageUrl(item.screenshot_url) || item.screenshot_url}
              alt={displayTitle}
              className="w-full h-full object-cover"
            />
          ) : (
            <LinkPreview
              url={item.url}
              ogImage={item.thumbnail_url}
              screenshotUrl={item.screenshot_url}
              description={item.description}
              platform={item.platform}
              hideLabel={true}
            />
          )}
        </div>
        <p className="text-xs font-medium text-gray-900 line-clamp-1">{displayTitle}</p>
      </div>
    )
  }

  // Full version for unplanned section
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={handleClick}
      className={`bg-white rounded-lg border border-gray-200 p-2 w-32 md:w-40 cursor-pointer hover:shadow-md transition-shadow ${
        isDragging ? 'opacity-50' : ''
      }`}
    >
      <div className="aspect-video rounded mb-2 overflow-hidden bg-gray-100">
        {item.screenshot_url ? (
          <img
            src={getProxiedImageUrl(item.screenshot_url) || item.screenshot_url}
            alt={displayTitle}
            className="w-full h-full object-cover"
          />
        ) : (
          <LinkPreview
            url={item.url}
            ogImage={item.thumbnail_url}
            screenshotUrl={item.screenshot_url}
            description={item.description}
            platform={item.platform}
            hideLabel={true}
          />
        )}
      </div>
      <p className="text-xs md:text-sm font-medium text-gray-900 line-clamp-2">
        {displayTitle}
      </p>
    </div>
  )
}

// Place List Item Component (for list view in unplanned section)
interface PlaceListItemProps {
  item: SavedItem
  isDragging: boolean
  onSelect?: () => void
  onAssignDate?: () => void
  isMobile?: boolean
}

function PlaceListItem({ item, isDragging, onSelect, onAssignDate, isMobile = false }: PlaceListItemProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: item.id,
  })

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined

  const displayTitle = item.title || getHostname(item.url)
  const imageUrl = item.screenshot_url || item.thumbnail_url

  // Parse categories and statuses
  const parseCategories = (cat: string | null): string[] => {
    if (!cat) return []
    try {
      const parsed = JSON.parse(cat)
      if (Array.isArray(parsed)) return parsed
      return [parsed]
    } catch {
      return [cat]
    }
  }
  
  const parseStatuses = (stat: string | null): string[] => {
    if (!stat) return []
    try {
      const parsed = JSON.parse(stat)
      if (Array.isArray(parsed)) return parsed
      return [parsed]
    } catch {
      return [stat]
    }
  }

  const categories = parseCategories(item.category)
  const statuses = parseStatuses(item.status ?? null)

  const handleClick = (e: React.MouseEvent) => {
    if (isDragging) {
      e.stopPropagation()
      return
    }
    
    e.stopPropagation()
    
    if (isMobile && onAssignDate) {
      onAssignDate()
    } else if (onSelect) {
      onSelect()
    }
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={handleClick}
      className={`bg-white rounded-lg border border-gray-200 p-3 cursor-pointer hover:shadow-md hover:border-gray-300 transition-all ${
        isDragging ? 'opacity-50' : ''
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Thumbnail */}
        <div className="w-20 h-20 md:w-24 md:h-24 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={displayTitle}
              className="w-full h-full object-cover"
            />
          ) : (
            <LinkPreview
              url={item.url}
              ogImage={item.thumbnail_url}
              screenshotUrl={item.screenshot_url}
              description={item.description}
              platform={item.platform}
              hideLabel={true}
            />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h4 className="text-sm md:text-base font-semibold text-gray-900 mb-1 line-clamp-1">
            {displayTitle}
          </h4>
          
          {cleanDisplayText(item.description) && (
            <p className="text-xs md:text-sm text-gray-600 mb-2 line-clamp-2">
              {cleanDisplayText(item.description)}
            </p>
          )}

          {/* Location */}
          {(item.place_name || item.formatted_address || item.location_city) && (
            <div className="flex items-center gap-1 mb-2">
              <svg className="w-3 h-3 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <p className="text-xs text-gray-600 truncate">
                {item.place_name || item.formatted_address || 
                 (item.location_city && item.location_country 
                   ? `${item.location_city}, ${item.location_country}` 
                   : item.location_city || item.location_country || '')}
              </p>
            </div>
          )}

          {/* Categories and Statuses */}
          {(categories.length > 0 || statuses.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {categories.map((category, index) => (
                <span
                  key={`cat-${index}`}
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800"
                >
                  {category}
                </span>
              ))}
              {statuses.map((status, index) => (
                <span
                  key={`stat-${index}`}
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
                >
                  {status}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Drag Handle Indicator */}
        <div className="flex-shrink-0 text-gray-400">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
          </svg>
        </div>
      </div>
    </div>
  )
}