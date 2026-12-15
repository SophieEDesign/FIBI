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
} from '@dnd-kit/core'
import { getHostname, isMobileDevice } from '@/lib/utils'
import Link from 'next/link'
import PlaceDetailDrawer from '@/components/PlaceDetailDrawer'
import CreateItineraryModal from '@/components/CalendarView/CreateItineraryModal'
import MoodboardGrid, { MoodboardDragPreview } from '@/components/CalendarView/MoodboardGrid'
import TripPlanView from '@/components/CalendarView/TripPlanView'
import PublicBoardDirectoryBar from '@/components/PublicBoardDirectoryBar'
import VideoFeed from '@/components/VideoFeed'
import TripBoardCard from '@/components/TripBoardCard'
import LibraryMapPreview from '@/components/LibraryMapPreview'
import TripCostSummary from '@/components/TripCostSummary'
import { useCostData } from '@/lib/costing/use-cost-data'
import { totalForTrip } from '@/lib/costing/trip-places'
import { tripTotalLabel } from '@/lib/costing/trip-total'
import { matchesTripFilter, pickFeaturedTrip, type TripBoardFilter } from '@/lib/trip-board-meta'
import { validateTripDates } from '@/lib/trip-days'
import { reorderTripPlaces as persistReorderTripPlaces } from '@/lib/trip-place-writes'
import { useSearchParams } from 'next/navigation'
import type { User } from '@supabase/supabase-js'

interface CalendarViewProps {
  user: User
  initialItineraries?: Itinerary[]
  initialItems?: SavedItem[]
}

export default function CalendarView({
  user,
  initialItineraries,
  initialItems,
}: CalendarViewProps) {
  const [items, setItems] = useState<SavedItem[]>(initialItems ?? [])
  const [itineraries, setItineraries] = useState<Itinerary[]>(initialItineraries ?? [])
  const [loading, setLoading] = useState(!(initialItems && initialItineraries))
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draggedItem, setDraggedItem] = useState<SavedItem | null>(null)
  const [selectedItem, setSelectedItem] = useState<SavedItem | null>(null)
  const [isMobile, setIsMobile] = useState(false)
  const [showCreateItineraryModal, setShowCreateItineraryModal] = useState(false)
  const [newItineraryName, setNewItineraryName] = useState('')
  const [newTripStart, setNewTripStart] = useState('')
  const [newTripEnd, setNewTripEnd] = useState('')
  const [creatingItinerary, setCreatingItinerary] = useState(false)
  const [tripDateError, setTripDateError] = useState<string | null>(null)
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareStep, setShareStep] = useState<'choose' | 'link'>('choose')
  const [shareType, setShareType] = useState<'copy' | 'collaborate'>('copy')
  const [shareCollaborators, setShareCollaborators] = useState<{ user_id: string | null; invited_email: string | null; full_name: string | null }[]>([])
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareToken, setShareToken] = useState<string | null>(null)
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
  const [savingTripDates, setSavingTripDates] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const [itineraryComments, setItineraryComments] = useState<{ id: string; user_id: string; body: string; created_at: string; author_name: string }[]>([])
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [newCommentBody, setNewCommentBody] = useState('')
  const [postingComment, setPostingComment] = useState(false)
  const [tripContentView, setTripContentView] = useState<'board' | 'plan' | 'videos'>('board')
  const [boardSort, setBoardSort] = useState<'position' | 'title' | 'date-added' | 'category'>('position')
  const [boardGroupBy, setBoardGroupBy] = useState<'none' | 'category' | 'location' | 'liked' | 'planned'>('none')
  const [tripPickerOpen, setTripPickerOpen] = useState(false) // Mobile trip switcher overlay
  const [tripBoardFilter, setTripBoardFilter] = useState<TripBoardFilter>('all')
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
      } else {
        setItineraries(data || [])
      }
    } catch (error) {
      console.error('Error loading itineraries:', error)
      setItineraries([])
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
        return
      }
      const userIds = rows.map((r) => r.user_id).filter(Boolean) as string[]
      if (userIds.length === 0) {
        setShareCollaborators(rows.map((r) => ({ ...r, full_name: null })))
        return
      }
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', userIds)
      const nameByUserId = new Map((profiles || []).map((p) => [p.id, p.full_name]))
      setShareCollaborators(
        rows.map((r) => ({
          user_id: r.user_id,
          invited_email: r.invited_email,
          full_name: r.user_id ? (nameByUserId.get(r.user_id) ?? null) : null,
        }))
      )
    } catch (err) {
      console.error('Error loading collaborators:', err)
      setShareCollaborators([])
    }
  }

  const createItinerary = async (
    name: string,
    dates?: { start_date: string | null; end_date: string | null }
  ) => {
    if (!user || !name.trim()) return null

    try {
      const { data, error } = await supabase
        .from('itineraries')
        .insert({
          user_id: user.id,
          name: name.trim(),
          start_date: dates?.start_date || null,
          end_date: dates?.end_date || null,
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
    if (!newItineraryName.trim()) return
    const err = validateTripDates(newTripStart || null, newTripEnd || null)
    if (err) {
      setTripDateError(err)
      return
    }

    setCreatingItinerary(true)
    const newItinerary = await createItinerary(newItineraryName, {
      start_date: newTripStart || null,
      end_date: newTripEnd || null,
    })
    setCreatingItinerary(false)

    if (newItinerary) {
      setSelectedItineraryId(newItinerary.id)
      setShowCreateItineraryModal(false)
      setNewItineraryName('')
      setNewTripStart('')
      setNewTripEnd('')
      setTripDateError(null)
      if (newTripStart && newTripEnd) setTripContentView('plan')
    }
  }

  const handleShareItinerary = async () => {
    if (!selectedItineraryId) {
      console.warn('Cannot share: No itinerary selected')
      return
    }
    setShareStep('choose')
    setShareUrl(null)
    setShareToken(null)
    setShareType('copy')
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
        if (data.board_url && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(data.board_url)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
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

    try {
      // Fallback for older browsers
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl)
      } else {
        // Fallback: create temporary textarea element
        const textarea = document.createElement('textarea')
        textarea.value = shareUrl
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
        textarea.value = shareUrl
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
    const err = validateTripDates(editTripStart || null, editTripEnd || null)
    if (err) {
      setTripDateError(err)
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

  const boardDragEnabled = boardSort === 'position' && boardGroupBy === 'none'

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event
    setActiveId(active.id as string)
    const item = items.find((i) => i.id === active.id)
    setDraggedItem(item || null)
  }

  const reorderTripPlaces = async (itemId: string, newIndex: number) => {
    if (!selectedItineraryId) return
    await persistReorderTripPlaces({
      supabase,
      tripPlacesOrdered,
      setItems,
      itemId,
      newIndex,
      onError: loadItems,
    })
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    setDraggedItem(null)

    if (!over || !selectedItineraryId || !boardDragEnabled) return

    const itemId = active.id as string
    const overId = over.id as string

    if (overId === 'moodboard') {
      await reorderTripPlaces(itemId, tripPlacesOrdered.length - 1)
      return
    }
    const newIndex = tripPlacesOrdered.findIndex((i) => i.id === overId)
    if (newIndex !== -1) {
      await reorderTripPlaces(itemId, newIndex)
    }
  }

    const hasPlacesNoTrips = !loading && items.length > 0 && itineraries.length === 0

  const filteredItineraries = useMemo(
    () => itineraries.filter((t) => matchesTripFilter(t, tripBoardFilter, user?.id)),
    [itineraries, tripBoardFilter, user?.id]
  )

  const featuredItinerary = useMemo(
    () => pickFeaturedTrip(filteredItineraries, items),
    [filteredItineraries, items]
  )

  const gridItineraries = useMemo(
    () => filteredItineraries.filter((t) => t.id !== featuredItinerary?.id),
    [filteredItineraries, featuredItinerary]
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
              Start a new trip
            </button>
          </div>
        )}

        {/* Landing intro when browsing all trips */}
        {!hasPlacesNoTrips && selectedItineraryId === null && itineraries.length > 0 && (
          <div className="mb-6 md:mb-8">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-charcoal">
                  Trips
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-secondary max-w-md leading-relaxed">
                  Organise places into trips, weekends away and someday ideas.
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

        {!hasPlacesNoTrips && !selectedItineraryId && (
            /* All trips landing: featured board + visual grid — outside DndContext so taps stay clean */
            <div className="mb-8 space-y-6">
              {filteredItineraries.length === 0 ? (
                <div className="rounded-[22px] border border-[color:var(--border-subtle)] bg-white px-6 py-12 text-center shadow-soft">
                  <p className="text-secondary">
                    {tripBoardFilter === 'all'
                      ? 'No trips yet. Start with somewhere you want to go.'
                      : 'Nothing here yet.'}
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
                  {featuredItinerary && (
                    <TripBoardCard
                      itinerary={featuredItinerary}
                      items={items}
                      featured
                      costLabel={tripCostLabels[featuredItinerary.id]}
                      onOpen={() => setSelectedItineraryId(featuredItinerary.id)}
                    />
                  )}

                  {gridItineraries.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                      {gridItineraries.map((itinerary) => (
                        <TripBoardCard
                          key={itinerary.id}
                          itinerary={itinerary}
                          items={items}
                          costLabel={tripCostLabels[itinerary.id]}
                          onOpen={() => setSelectedItineraryId(itinerary.id)}
                        />
                      ))}
                    </div>
                  )}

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
                            className="p-2 rounded-xl text-[#6b7280] hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Share trip"
                            aria-label="Share trip"
                          >
                            {loadingShare ? (
                              <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                            ) : (
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                              </svg>
                            )}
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
                            setTripDateError(validateTripDates(e.target.value || null, editTripEnd || null))
                          }}
                          className="px-2 py-1 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-sky-400/20 focus:border-gray-400"
                        />
                        <span className="text-gray-400">–</span>
                        <input
                          type="date"
                          value={editTripEnd}
                          onChange={(e) => {
                            setEditTripEnd(e.target.value)
                            setTripDateError(validateTripDates(editTripStart || null, e.target.value || null))
                          }}
                          className="px-2 py-1 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-sky-400/20 focus:border-gray-400"
                        />
                        <button
                          type="button"
                          onClick={saveTripDates}
                          disabled={savingTripDates}
                          className="text-sm font-medium text-gray-700 hover:text-gray-900"
                        >
                          {savingTripDates ? 'Saving…' : 'Save dates'}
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
                        <p className="mt-2 text-sm text-red-600">{tripDateError}</p>
                      )}
                    </div>
                  )
                }

                return (
                  <div className="mb-6">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-2xl md:text-3xl font-semibold text-[#36454F] flex-1 min-w-0">{trip.name}</h2>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleShareItinerary()}
                          disabled={loadingShare}
                          className="p-2 rounded-xl text-[#6b7280] hover:bg-gray-100 transition-colors relative group disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Share trip"
                          aria-label="Share trip"
                        >
                          {loadingShare ? (
                            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                          ) : (
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                            </svg>
                          )}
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

              {selectedItineraryId && (
                <TripCostSummary
                  places={tripPlacesOrdered}
                  profile={costData.profile}
                  profileChecked={costData.profileChecked}
                  scenarios={costData.scenarios}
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

              {/* Board / Plan / Videos */}
              <div className="mb-4 flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setTripContentView('board')}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    tripContentView === 'board'
                      ? 'bg-accent text-white'
                      : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => setTripContentView('plan')}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    tripContentView === 'plan'
                      ? 'bg-accent text-white'
                      : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Plan
                </button>
                <button
                  type="button"
                  onClick={() => setTripContentView('videos')}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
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
              ) : tripContentView === 'plan' && selectedItinerary ? (
                <TripPlanView
                  trip={selectedItinerary}
                  places={tripPlacesOrdered}
                  setItems={setItems}
                  onSelectItem={setSelectedItem}
                  onReload={loadItems}
                  onRequestEditDates={() => {
                    setEditingTripDates(true)
                    setEditTripStart(selectedItinerary.start_date || '')
                    setEditTripEnd(selectedItinerary.end_date || '')
                    setTripDateError(null)
                  }}
                  canEdit
                />
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                >
                  {tripPlacesOrdered.length === 0 && (
                    <div className="max-w-xl mx-auto text-center py-14 md:py-20">
                      <h2 className="text-2xl md:text-3xl font-medium text-charcoal mb-3 leading-tight">
                        Start shaping this trip.
                      </h2>
                      <p className="text-base text-secondary mb-8 leading-relaxed">
                        Add places to build your board.
                      </p>
                      <Link
                        href={selectedItineraryId ? `/app/add?itinerary_id=${selectedItineraryId}` : '/app/add'}
                        className="inline-block bg-accent text-white px-8 py-3 rounded-full font-medium hover:bg-accent-hover transition-colors"
                      >
                        Add a place
                      </Link>
                    </div>
                  )}

                  {tripPlacesOrdered.length > 0 && (
                    <div className="mt-4">
                      <div className="flex flex-wrap items-center gap-3 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-600">Sort</span>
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
                          <span className="text-sm font-medium text-gray-600">Group</span>
                          <select
                            value={boardGroupBy}
                            onChange={(e) => setBoardGroupBy(e.target.value as 'none' | 'category' | 'location' | 'liked' | 'planned')}
                            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white text-gray-800 focus:ring-2 focus:ring-sky-400 focus:border-transparent"
                          >
                            <option value="none">None</option>
                            <option value="category">Category</option>
                            <option value="location">Location</option>
                            <option value="liked">Liked</option>
                            <option value="planned">Ready</option>
                          </select>
                        </div>
                        {!boardDragEnabled && (
                          <p className="text-xs text-secondary w-full sm:w-auto">
                            Drag to reorder when sorted by order on board.
                          </p>
                        )}
                      </div>
                      <MoodboardGrid
                        boardDisplay={boardDisplay}
                        activeId={activeId}
                        onSelect={(item) => setSelectedItem(item)}
                        onToggleIcon={handleToggleIcon}
                        onThumbnailPersisted={(itemId, thumbnailUrl) => {
                          setItems((prev) =>
                            prev.map((it) =>
                              it.id === itemId ? { ...it, thumbnail_url: thumbnailUrl } : it
                            )
                          )
                        }}
                        isMobile={isMobile}
                        dragEnabled={boardDragEnabled}
                      />
                    </div>
                  )}
                  <DragOverlay>
                    {draggedItem ? <MoodboardDragPreview item={draggedItem} /> : null}
                  </DragOverlay>
                </DndContext>
              )}
        </>
        )}

        {/* Place Detail Drawer */}
        {selectedItem && (
          <PlaceDetailDrawer
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            onItemUpdate={(updated) => {
              setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))
            }}
            isMobile={isMobile}
          />
        )}

        <CreateItineraryModal
          isOpen={showCreateItineraryModal}
          name={newItineraryName}
          onNameChange={setNewItineraryName}
          startDate={newTripStart}
          endDate={newTripEnd}
          onStartDateChange={(v) => {
            setNewTripStart(v)
            setTripDateError(validateTripDates(v || null, newTripEnd || null))
          }}
          onEndDateChange={(v) => {
            setNewTripEnd(v)
            setTripDateError(validateTripDates(newTripStart || null, v || null))
          }}
          dateError={tripDateError}
          creating={creatingItinerary}
          onCreate={handleCreateItinerary}
          onClose={() => {
            setShowCreateItineraryModal(false)
            setNewItineraryName('')
            setNewTripStart('')
            setNewTripEnd('')
            setTripDateError(null)
          }}
        />

        {/* Share trip modal */}
        {showShareModal && (
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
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
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900">Share trip</h2>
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
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent"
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
                    <p className="text-xs text-gray-600 mt-2">
                      Shared with: {shareCollaborators.map((c) => c.full_name || c.invited_email || 'Unknown').join(', ')}
                    </p>
                  )}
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

        {/* Empty States */}
        {!loading && items.length === 0 && (
          <div className="text-center py-12 md:py-16">
            <div className="mb-4">
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            </div>
            <h2 className="text-xl md:text-2xl font-semibold text-gray-900 mb-2">
              No saved places yet
            </h2>
            <p className="text-sm md:text-base text-gray-600 mb-6">
              Start with something you love.
            </p>
            <Link
              href="/add"
              className="inline-block bg-accent text-white px-6 py-2 rounded-full text-sm font-medium hover:bg-accent-hover transition-colors"
            >
              Add your first place
            </Link>
          </div>
        )}

      </main>
    </div>
  )
}

