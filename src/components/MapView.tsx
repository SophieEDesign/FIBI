'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SavedItem, Itinerary } from '@/types/database'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import LinkPreview from '@/components/LinkPreview'
import EmbedPreview from '@/components/EmbedPreview'
import { displayExperienceTitle } from '@/lib/utils'
import { plannedDateWhenAddedToTrip } from '@/lib/trip-event-dates'
import { syncPlanDatesFromEvents } from '@/lib/sync-plan-event-dates'

// Parse a saved item's coordinates (PostgreSQL numeric can arrive as string)
function toLatLng(item: SavedItem): { lat: number; lng: number } | null {
  if (item.latitude == null || item.longitude == null) return null
  const lat = Number(item.latitude)
  const lng = Number(item.longitude)
  if (!isFinite(lat) || !isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

// Google Maps types are defined in src/types/google-maps.d.ts
// Note: Using 'any' here because the google namespace isn't resolving in the build
// The runtime types are correct - window.google.maps.Marker and window.google.maps.Map
// are properly typed via the Window interface in src/types/google-maps.d.ts
type GoogleMapsMarker = any // google.maps.Marker (namespace resolution issue)
type GoogleMapsMap = any // google.maps.Map (namespace resolution issue)

interface MapMarker {
  item: SavedItem
  marker: GoogleMapsMarker
}

export default function MapView() {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<GoogleMapsMap | null>(null)
  const markersRef = useRef<MapMarker[]>([])
  const [isGoogleLoaded, setIsGoogleLoaded] = useState(false)
  const [items, setItems] = useState<SavedItem[]>([])
  const [itineraries, setItineraries] = useState<Itinerary[]>([])
  const [selectedItineraryId, setSelectedItineraryId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [mapZoom, setMapZoom] = useState(10)
  const [selectedItem, setSelectedItem] = useState<SavedItem | null>(null)
  const [showCreateItineraryModal, setShowCreateItineraryModal] = useState(false)
  const [newItineraryName, setNewItineraryName] = useState('')
  const [creatingItinerary, setCreatingItinerary] = useState(false)
  const [showCalendarModal, setShowCalendarModal] = useState(false)
  const [calendarModalItineraryId, setCalendarModalItineraryId] = useState<string | null>(null)
  const [savingCalendar, setSavingCalendar] = useState(false)
  const supabase = createClient()
  const router = useRouter()

  // Load Google Maps script
  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY

    if (!apiKey) {
      console.warn('Google Maps API key not found. Map will not load.')
      setLoading(false)
      return
    }

    // Helper function to check if Google Maps is fully loaded
    const checkGoogleMapsLoaded = () => {
      return !!(
        window.google?.maps?.Map &&
        window.google?.maps?.MapTypeId &&
        window.google?.maps?.Marker &&
        window.google?.maps?.LatLng &&
        window.google?.maps?.LatLngBounds
      )
    }

    // Check if script is already loaded and fully initialized
    if (checkGoogleMapsLoaded()) {
      setIsGoogleLoaded(true)
      return
    }

    // Check if script tag already exists
    const existingScript = document.querySelector('script[src*="maps.googleapis.com"]')
    if (existingScript) {
      const checkAndSetLoaded = () => {
        // Wait a bit for the API to fully initialize
        const checkInterval = setInterval(() => {
          if (checkGoogleMapsLoaded()) {
            clearInterval(checkInterval)
            setIsGoogleLoaded(true)
          }
        }, 50)
        
        // Timeout after 5 seconds
        setTimeout(() => {
          clearInterval(checkInterval)
          if (checkGoogleMapsLoaded()) {
            setIsGoogleLoaded(true)
          } else {
            console.warn('Google Maps script loaded but API not fully initialized')
          }
        }, 5000)
      }
      
      existingScript.addEventListener('load', checkAndSetLoaded)
      // Also check immediately in case it's already loaded
      if (checkGoogleMapsLoaded()) {
        setIsGoogleLoaded(true)
      } else {
        checkAndSetLoaded()
      }
      return
    }

    // Load the script with loading=async parameter (recommended by Google)
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&loading=async`
    script.async = true
    script.defer = true
    script.onload = () => {
      // Wait for the API to fully initialize
      const checkInterval = setInterval(() => {
        if (checkGoogleMapsLoaded()) {
          clearInterval(checkInterval)
          setIsGoogleLoaded(true)
        }
      }, 50)
      
      // Timeout after 5 seconds
      setTimeout(() => {
        clearInterval(checkInterval)
        if (checkGoogleMapsLoaded()) {
          setIsGoogleLoaded(true)
        } else {
          console.error('Google Maps script loaded but API not fully initialized')
          setLoading(false)
        }
      }, 5000)
    }
    script.onerror = () => {
      console.error('Failed to load Google Maps script')
      setLoading(false)
    }
    document.head.appendChild(script)
  }, [])

  // Load itineraries
  const loadItineraries = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) return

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

  const createItinerary = async (name: string) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user || !name.trim()) return null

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
    if (!newItineraryName.trim()) return

    setCreatingItinerary(true)
    const newItinerary = await createItinerary(newItineraryName)
    setCreatingItinerary(false)

    if (newItinerary) {
      setSelectedItineraryId(newItinerary.id)
      setShowCreateItineraryModal(false)
      setNewItineraryName('')
    }
  }

  const handleSaveCalendar = async () => {
    if (!selectedItem) return

    setSavingCalendar(true)
    try {
      const tripChanged = calendarModalItineraryId !== (selectedItem.itinerary_id || null)
      const updateData: {
        itinerary_id: string | null
        trip_position: number | null
        planned_date?: string | null
      } = {
        itinerary_id: calendarModalItineraryId,
        trip_position: null,
      }

      if (calendarModalItineraryId) {
        const { data: maxRow } = await supabase
          .from('saved_items')
          .select('trip_position')
          .eq('itinerary_id', calendarModalItineraryId)
          .order('trip_position', { ascending: false })
          .limit(1)
          .maybeSingle()
        updateData.trip_position = maxRow?.trip_position != null ? maxRow.trip_position + 1 : 0
      }

      if (tripChanged) {
        updateData.planned_date = calendarModalItineraryId
          ? plannedDateWhenAddedToTrip(selectedItem)
          : null
      }

      const { error } = await supabase
        .from('saved_items')
        .update(updateData)
        .eq('id', selectedItem.id)

      if (error) throw error

      if (tripChanged && calendarModalItineraryId) {
        const datePatch = await syncPlanDatesFromEvents(supabase, calendarModalItineraryId)
        if (datePatch) {
          setItineraries((prev) =>
            prev.map((trip) => (trip.id === calendarModalItineraryId ? { ...trip, ...datePatch } : trip))
          )
        }
      }

      setItems((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id
            ? {
                ...item,
                itinerary_id: calendarModalItineraryId || null,
                trip_position: updateData.trip_position ?? null,
                ...(tripChanged ? { planned_date: updateData.planned_date ?? null } : {}),
              }
            : item
        )
      )

      setSelectedItem({
        ...selectedItem,
        itinerary_id: calendarModalItineraryId || null,
        trip_position: updateData.trip_position ?? null,
        ...(tripChanged ? { planned_date: updateData.planned_date ?? null } : {}),
      })

      setShowCalendarModal(false)
      setCalendarModalItineraryId(null)
    } catch (error) {
      console.error('Error saving trip assignment:', error)
      alert("That didn't work. Try again.")
    } finally {
      setSavingCalendar(false)
    }
  }

  // Fetch saved items with locations
  const fetchItems = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        const intended =
          typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : '/app/map'
        router.push(`/login?redirect=${encodeURIComponent(intended)}`)
        return
      }

      // First, fetch ALL items to see what we have
      const { data: allData, error: allError } = await supabase
        .from('saved_items')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (allError) {
        console.error('Error fetching all items:', allError)
        setItems([])
        return
      }

      console.log('MapView: All items fetched:', allData?.length || 0)
      if (allData && allData.length > 0) {
        console.log('MapView: Sample item:', {
          id: allData[0].id,
          title: allData[0].title,
          latitude: allData[0].latitude,
          longitude: allData[0].longitude,
          hasLat: allData[0].latitude != null,
          hasLng: allData[0].longitude != null,
        })
      }

      // Filter for items with valid coordinates
      // Handle both number and string types (PostgreSQL NUMERIC can come back as string)
      const itemsWithCoords = (allData || []).filter(item => {
        // Check if latitude exists and is valid
        const lat = item.latitude
        const hasLat = lat != null && !isNaN(Number(lat))
        
        // Check if longitude exists and is valid
        const lng = item.longitude
        const hasLng = lng != null && !isNaN(Number(lng))
        
        if (!hasLat || !hasLng) {
          console.log('MapView: Filtering out item without valid coordinates:', {
            id: item.id,
            title: item.title,
            latitude: lat,
            longitude: lng,
            latType: typeof lat,
            lngType: typeof lng,
          })
        }
        
        return hasLat && hasLng
      })

      console.log('MapView: Items with coordinates:', itemsWithCoords.length, 'out of', allData?.length || 0)
      // Store all items - filtering by itinerary happens in useMemo
      setItems(itemsWithCoords)
    } catch (error) {
      console.error('Error fetching items:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let subscription: any = null

    const setupSubscription = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        const intended =
          typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : '/app/map'
        router.push(`/login?redirect=${encodeURIComponent(intended)}`)
        return
      }

      // Initial fetch
      await fetchItems()
      await loadItineraries()

      // Subscribe to real-time changes
      const channel = supabase
        .channel('saved_items_changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'saved_items',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            console.log('MapView: Real-time change detected:', payload.eventType, payload.new || payload.old)
            // Refetch items when any change occurs
            fetchItems()
          }
        )
        .subscribe()

      subscription = channel
    }

    setupSubscription()

    return () => {
      if (subscription) {
        subscription.unsubscribe()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, router])

  // Initialize map (only once) - use callback to ensure ref is set
  useEffect(() => {
    console.log('MapView: Map initialization effect running', { 
      isGoogleLoaded, 
      hasMapRef: !!mapRef.current, 
      hasMapInstance: !!mapInstanceRef.current 
    })
    
    if (!isGoogleLoaded) {
      console.log('MapView: Google Maps not loaded yet')
      return
    }
    
    if (mapInstanceRef.current) {
      console.log('MapView: Map instance already exists')
      return
    }
    
    // Wait for ref to be available (component needs to render first)
    if (!mapRef.current) {
      console.log('MapView: Map ref not available yet, waiting...')
      // Use requestAnimationFrame to wait for next render cycle
      let timeoutId: NodeJS.Timeout | null = null
      const rafId = requestAnimationFrame(() => {
        // Then use a small timeout to ensure DOM is ready
        timeoutId = setTimeout(() => {
          if (mapRef.current && !mapInstanceRef.current && isGoogleLoaded) {
            console.log('MapView: Map ref now available, creating map')
            createMapInstance()
          } else {
            console.log('MapView: Still waiting for ref after timeout', {
              hasRef: !!mapRef.current,
              hasInstance: !!mapInstanceRef.current,
              isGoogleLoaded
            })
          }
        }, 200)
      })
      return () => {
        cancelAnimationFrame(rafId)
        if (timeoutId) clearTimeout(timeoutId)
      }
    }

    createMapInstance()
  }, [isGoogleLoaded])

  // Separate function to initialize the map
  const createMapInstance = () => {
    if (!mapRef.current || mapInstanceRef.current || !isGoogleLoaded) {
      console.log('MapView: Cannot create map instance', {
        hasRef: !!mapRef.current,
        hasInstance: !!mapInstanceRef.current,
        isGoogleLoaded
      })
      return
    }

    // Ensure Google Maps API is fully loaded and MapTypeId is available
    if (!window.google?.maps?.Map || !window.google?.maps?.MapTypeId) {
      console.log('MapView: Google Maps API not fully initialized yet', {
        hasMap: !!window.google?.maps?.Map,
        hasMapTypeId: !!window.google?.maps?.MapTypeId
      })
      return
    }

    console.log('MapView: Creating map instance')
    // Calm, desaturated map style
    const mapStyle: Array<{
      featureType?: string
      elementType?: string
      stylers?: Array<{ [key: string]: any }>
    }> = [
      {
        featureType: 'poi',
        elementType: 'labels',
        stylers: [{ visibility: 'off' }],
      },
      {
        featureType: 'transit',
        stylers: [{ visibility: 'off' }],
      },
      {
        featureType: 'road',
        elementType: 'labels',
        stylers: [{ visibility: 'simplified' }],
      },
      {
        featureType: 'water',
        stylers: [{ saturation: -50 }, { lightness: 20 }],
      },
      {
        featureType: 'landscape',
        stylers: [{ saturation: -50 }, { lightness: 10 }],
      },
    ]

    // Create map (only once)
    // Use string literal 'roadmap' instead of MapTypeId.ROADMAP for better compatibility
    const map = new window.google.maps.Map(mapRef.current, {
      zoom: 2,
      center: { lat: 20, lng: 0 },
      mapTypeId: window.google.maps.MapTypeId?.ROADMAP || 'roadmap',
      styles: mapStyle,
      disableDefaultUI: false,
      zoomControl: true,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
    })

    mapInstanceRef.current = map
    console.log('MapView: Map instance created successfully', { hasMap: !!mapInstanceRef.current })
    setMapZoom(typeof map.getZoom === 'function' ? Number(map.getZoom()) : 10)

    // Close modal when clicking on map
    const mapClickListener = map.addListener('click', () => {
      setSelectedItem(null)
    })
    const zoomListener = map.addListener('zoom_changed', () => {
      const z = map.getZoom?.()
      if (typeof z === 'number') setMapZoom(z)
    })

    return () => {
      window.google.maps.event.removeListener(mapClickListener)
      window.google.maps.event.removeListener(zoomListener)
    }
  }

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

  // Places that can be shown on the map, in carousel order
  const mappableItems = useMemo(() => filteredItems.filter((item) => toLatLng(item) !== null), [filteredItems])

  // Bottom card carousel, kept in sync with the pins
  const carouselRef = useRef<HTMLDivElement>(null)
  const carouselScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scrollCarouselTo = (id: string) => {
    const el = carouselRef.current
    const card = el?.querySelector<HTMLElement>(`[data-item-id="${id}"]`)
    if (!el || !card) return
    el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.clientWidth) / 2, behavior: 'smooth' })
  }

  const handleCarouselScroll = () => {
    if (carouselScrollTimer.current) clearTimeout(carouselScrollTimer.current)
    carouselScrollTimer.current = setTimeout(() => {
      const el = carouselRef.current
      if (!el) return
      const centre = el.scrollLeft + el.clientWidth / 2
      let bestId: string | null = null
      let bestDist = Infinity
      for (const card of Array.from(el.querySelectorAll<HTMLElement>('[data-item-id]'))) {
        const dist = Math.abs(card.offsetLeft + card.clientWidth / 2 - centre)
        if (dist < bestDist) {
          bestDist = dist
          bestId = card.dataset.itemId || null
        }
      }
      const next = bestId ? mappableItems.find((i) => i.id === bestId) : undefined
      if (next && next.id !== selectedItem?.id) {
        setSelectedItem(next)
        const pos = toLatLng(next)
        if (pos) mapInstanceRef.current?.panTo(pos)
      }
    }, 120)
  }

  // Update markers when items change. Dense maps use a light grid cluster.
  useEffect(() => {
    if (!isGoogleLoaded || !mapInstanceRef.current) {
      console.log('MapView: Waiting for Google Maps to load or map instance', { isGoogleLoaded, hasMapInstance: !!mapInstanceRef.current })
      return
    }
    
    const map = mapInstanceRef.current
    
    // Filter items with valid coordinates (should already be filtered, but double-check)
    const itemsWithLocations = filteredItems.filter(item => {
      const lat = item.latitude
      const lng = item.longitude
      // Check for null and ensure they're valid numbers
      return lat != null && !isNaN(Number(lat)) &&
             lng != null && !isNaN(Number(lng))
    })
    console.log('MapView: Updating markers with items', { totalItems: items.length, itemsWithLocations: itemsWithLocations.length })
    
    // Clear existing markers
    markersRef.current.forEach(({ marker }) => marker.setMap(null))
    markersRef.current = []

    if (itemsWithLocations.length === 0) {
      console.log('MapView: No items with locations, cleared markers')
      return
    }

    const zoom = mapZoom
    const useClusters = itemsWithLocations.length > 40 && zoom < 11
    const cellSize = zoom < 8 ? 1 : zoom < 10 ? 0.35 : 0.12

    type PlotPoint = { item: typeof itemsWithLocations[0]; lat: number; lng: number; count: number }
    const plotPoints: PlotPoint[] = []

    if (useClusters) {
      const cells = new Map<string, PlotPoint>()
      for (const item of itemsWithLocations) {
        const lat = typeof item.latitude === 'string' ? parseFloat(item.latitude) : Number(item.latitude)
        const lng = typeof item.longitude === 'string' ? parseFloat(item.longitude) : Number(item.longitude)
        if (!isFinite(lat) || !isFinite(lng)) continue
        const key = `${Math.round(lat / cellSize)}_${Math.round(lng / cellSize)}`
        const existing = cells.get(key)
        if (existing) {
          existing.count += 1
          existing.lat = (existing.lat * (existing.count - 1) + lat) / existing.count
          existing.lng = (existing.lng * (existing.count - 1) + lng) / existing.count
        } else {
          cells.set(key, { item, lat, lng, count: 1 })
        }
      }
      plotPoints.push(...cells.values())
    } else {
      for (const item of itemsWithLocations) {
        const lat = typeof item.latitude === 'string' ? parseFloat(item.latitude) : Number(item.latitude)
        const lng = typeof item.longitude === 'string' ? parseFloat(item.longitude) : Number(item.longitude)
        if (!isFinite(lat) || !isFinite(lng)) continue
        plotPoints.push({ item, lat, lng, count: 1 })
      }
    }

    // Create markers for each item (only those with valid coordinates)
    const bounds = new window.google.maps.LatLngBounds()

    plotPoints.forEach(({ item, lat, lng, count }) => {
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return

      const position = new window.google.maps.LatLng(lat, lng)
      const isCluster = count > 1

      // Sky default; gold = liked/saved; orchid = planned
      const fillColor = isCluster
        ? '#1B80C7'
        : item.liked
          ? '#E0A800'
          : item.planned
            ? '#C888D8'
            : '#2E9EE8'
      const pinIcon = {
        path: window.google.maps.SymbolPath?.CIRCLE || 0,
        scale: isCluster ? 14 : 8,
        fillColor,
        fillOpacity: 0.92,
        strokeColor: '#FFFFFF',
        strokeWeight: 2,
        anchor: new window.google.maps.Point(0, 0),
      }

      const marker = new window.google.maps.Marker({
        position,
        map,
        icon: pinIcon,
        title: isCluster ? `${count} places here` : displayExperienceTitle(item),
        label: isCluster
          ? { text: String(count), color: '#FFFFFF', fontSize: '11px', fontWeight: '600' }
          : undefined,
        animation: isCluster ? undefined : window.google.maps.Animation?.DROP || undefined,
      })

      marker.addListener('click', () => {
        if (isCluster) {
          map.setCenter(position)
          map.setZoom(Math.min(16, (map.getZoom?.() ?? 10) + 2))
          return
        }
        setSelectedItem(item)
        scrollCarouselTo(item.id)
      })

      markersRef.current.push({ item, marker })
      bounds.extend(position)
    })

    // Fit map to show all markers
    if (itemsWithLocations.length > 0 && markersRef.current.length > 0) {
      console.log('MapView: Fitting bounds for', markersRef.current.length, 'markers')
      map.fitBounds(bounds)
      // Add padding
      const padding = 50
      map.padding = {
        top: padding,
        right: padding,
        bottom: padding,
        left: padding,
      }
    } else {
      console.warn('MapView: No markers to fit bounds', { itemsWithLocations: itemsWithLocations.length, markers: markersRef.current.length })
    }
  }, [isGoogleLoaded, filteredItems, mapZoom])

  // Highlight the selected pin
  useEffect(() => {
    if (!isGoogleLoaded || !window.google?.maps) return
    markersRef.current.forEach(({ item, marker }) => {
      const active = selectedItem?.id === item.id
      marker.setIcon({
        path: window.google.maps.SymbolPath?.CIRCLE || 0,
        scale: active ? 11 : 8,
        fillColor: active ? '#1f2937' : '#8B5CF6',
        fillOpacity: active ? 1 : 0.8,
        strokeColor: '#FFFFFF',
        strokeWeight: active ? 3 : 2,
        anchor: new window.google.maps.Point(0, 0),
      })
      marker.setZIndex(active ? 999 : undefined)
    })
  }, [selectedItem, filteredItems, isGoogleLoaded])

  useEffect(() => () => {
    if (carouselScrollTimer.current) clearTimeout(carouselScrollTimer.current)
  }, [])

  // Close modal when clicking outside (on backdrop)
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedItem) {
        setSelectedItem(null)
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [selectedItem])

  return (
    <div className="fixed top-0 left-0 right-0 bottom-0 flex flex-col md:top-16">
      {/* Simple header */}
      <div className="bg-[color:var(--surface-glass)] backdrop-blur-[18px] backdrop-saturate-150 border-b border-[color:var(--border-subtle)] z-40 md:sticky md:top-16">
        {/* Trip filter - Top */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent">
            <button
              onClick={() => setSelectedItineraryId(null)}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-fast ${
                selectedItineraryId === null
                  ? 'bg-accent text-white'
                  : 'bg-white text-secondary border border-[color:var(--border-default)] hover:bg-[color:var(--bg-subtle)]'
              }`}
            >
              All
            </button>
            {itineraries.map((itinerary) => (
              <button
                key={itinerary.id}
                onClick={() => setSelectedItineraryId(itinerary.id)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-fast ${
                  selectedItineraryId === itinerary.id
                    ? 'bg-accent text-white'
                    : 'bg-white text-secondary border border-[color:var(--border-default)] hover:bg-[color:var(--bg-subtle)]'
                }`}
              >
                {itinerary.name}
              </button>
            ))}
            <button
              onClick={() => setShowCreateItineraryModal(true)}
              className="px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap bg-white text-secondary border border-[color:var(--border-default)] hover:bg-[color:var(--bg-subtle)] transition-colors flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              New
            </button>
          </div>
          <Link
            href={selectedItineraryId ? `/app/add?itinerary_id=${selectedItineraryId}` : '/app/add'}
            className="hidden md:inline-flex shrink-0 items-center gap-2 h-10 px-4 rounded-full bg-accent text-white text-sm font-medium shadow-soft hover:bg-accent-hover transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Save an experience
          </Link>
        </div>
        
        {/* Header with logo and actions - hidden on desktop since DesktopNavigation provides this */}
        <div className="px-4 pb-3 flex items-center justify-between md:hidden">
          <Link href="/app" className="text-2xl font-bold text-[color:var(--text-primary)]">
            FIBI
          </Link>
          <Link
            href={selectedItineraryId ? `/app/add?itinerary_id=${selectedItineraryId}` : '/app/add'}
            className="text-sm text-secondary hover:text-[color:var(--text-primary)] transition-colors"
          >
            Add Place
          </Link>
        </div>
      </div>
      
      {/* Loading state overlay */}
      {(loading || !isGoogleLoaded) && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-30">
          <div className="text-center">
            <p className="text-gray-600 mb-2">
              {loading ? 'Loading map data...' : 'Loading Google Maps...'}
            </p>
            {!isGoogleLoaded && (
              <p className="text-sm text-gray-500">Google Maps API key may be missing</p>
            )}
          </div>
        </div>
      )}
      
      {/* Map container - always render so ref is available */}
      <div ref={mapRef} className="flex-1 w-full" />
      
      {/* Card carousel - swipe a card to highlight its pin; tap a pin to bring its card in */}
      {!loading && mappableItems.length > 0 && (
        <div className="absolute inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 z-40 pointer-events-none">
          <div
            ref={carouselRef}
            onScroll={handleCarouselScroll}
            className="pointer-events-auto relative flex gap-3 overflow-x-auto snap-x snap-mandatory px-[calc(50%-140px)] md:px-6 pb-2 [scrollbar-width:none]"
          >
            {mappableItems.map((item) => {
              const active = selectedItem?.id === item.id
              const title = displayExperienceTitle(item)
              const where = [item.location_city, item.location_country].filter(Boolean).join(', ')
              return (
                <div
                  key={item.id}
                  data-item-id={item.id}
                  className={`shrink-0 snap-center w-[280px] bg-white rounded-2xl shadow-soft-md overflow-hidden flex transition-shadow ${
                    active ? 'ring-2 ring-charcoal' : ''
                  }`}
                >
                  <Link href={`/item/${item.id}`} className="flex flex-1 min-w-0">
                    <div className="relative w-24 h-24 shrink-0 bg-gray-100 overflow-hidden">
                      {item.screenshot_url ? (
                        <img src={item.screenshot_url} alt={title} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <EmbedPreview url={item.url} thumbnailUrl={item.thumbnail_url} platform={item.platform} displayTitle={title} placeName={item.place_name} compact />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 p-3">
                      <p className="font-medium text-charcoal text-sm line-clamp-2">{title}</p>
                      {where && <p className="text-xs text-secondary truncate mt-0.5">{where}</p>}
                      <p className="text-xs text-secondary mt-1">
                        {item.platform}
                        {item.visited ? ' · Visited' : ''}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItem(item)
                      setCalendarModalItineraryId(item.itinerary_id || null)
                      setShowCalendarModal(true)
                    }}
                    className="self-start m-2 p-2 rounded-xl text-secondary hover:text-charcoal hover:bg-gray-50 transition-colors"
                    aria-label="Add to plan"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Empty state */}
      {filteredItems.length === 0 && !loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50/80 pointer-events-none z-30">
          <div className="text-center bg-white rounded-lg shadow-sm p-6 max-w-sm">
            <p className="text-gray-600 mb-2">No places on the map yet</p>
            <p className="text-sm text-gray-500 mb-4">
              Add a place with a location to see it here.
            </p>
            <Link
              href="/add"
              className="inline-block bg-accent text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-accent-hover transition-colors pointer-events-auto"
            >
              Add a place with location
            </Link>
          </div>
        </div>
      )}
      
      {/* Debug info (development only) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="absolute bottom-4 left-4 bg-black/70 text-white text-xs p-2 rounded pointer-events-none z-30">
          <div>Items: {items.length}</div>
          <div>Filtered: {filteredItems.length}</div>
          <div>Trip: {selectedItineraryId || 'All'}</div>
          <div>Loading: {loading ? 'yes' : 'no'}</div>
          <div>Google Loaded: {isGoogleLoaded ? 'yes' : 'no'}</div>
          <div>Map Instance: {mapInstanceRef.current ? 'yes' : 'no'}</div>
        </div>
      )}

      {/* Create trip modal */}
      {showCreateItineraryModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowCreateItineraryModal(false)
              setNewItineraryName('')
            }
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Start a new plan</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="trip-name" className="block text-sm font-medium text-gray-700 mb-2">
                  Plan name
                </label>
                <input
                  id="trip-name"
                  type="text"
                  value={newItineraryName}
                  onChange={(e) => setNewItineraryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newItineraryName.trim()) {
                      handleCreateItinerary()
                    }
                  }}
                  placeholder="e.g., Weekend Trip, Italy Ideas"
                  className="w-full px-4 py-2 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
                  autoFocus
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleCreateItinerary}
                  disabled={!newItineraryName.trim() || creatingItinerary}
                  className="flex-1 bg-accent text-white py-2 px-4 rounded-full font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creatingItinerary ? 'Creating…' : 'Start plan'}
                </button>
                <button
                  onClick={() => {
                    setShowCreateItineraryModal(false)
                    setNewItineraryName('')
                  }}
                  className="px-6 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add to trip modal */}
      {showCalendarModal && selectedItem && (
        <MapAddToTripModal
          item={selectedItem}
          itineraries={itineraries}
          selectedItineraryId={calendarModalItineraryId}
          onItineraryChange={setCalendarModalItineraryId}
          onSave={handleSaveCalendar}
          onClose={() => {
            setShowCalendarModal(false)
            setCalendarModalItineraryId(null)
          }}
          saving={savingCalendar}
        />
      )}
    </div>
  )
}

// Add to Trip Modal for Map preview
interface MapAddToTripModalProps {
  item: SavedItem
  itineraries: Itinerary[]
  selectedItineraryId: string | null
  onItineraryChange: (id: string | null) => void
  onSave: () => void
  onClose: () => void
  saving: boolean
}

function MapAddToTripModal({
  item,
  itineraries,
  selectedItineraryId,
  onItineraryChange,
  onSave,
  onClose,
  saving,
}: MapAddToTripModalProps) {
  const alreadyOnTrip = Boolean(item.itinerary_id)
  const removingFromTrip = alreadyOnTrip && !selectedItineraryId
  const modalTitle = alreadyOnTrip ? 'Change plan' : 'Add to plan'
  const saveLabel = removingFromTrip ? 'Remove from plan' : 'Save'
  const [showCreateItinerary, setShowCreateItinerary] = useState(false)
  const [newItineraryName, setNewItineraryName] = useState('')
  const [creatingItinerary, setCreatingItinerary] = useState(false)
  const supabase = createClient()

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose()
    }
  }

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
        .insert({ user_id: user.id, name: newItineraryName.trim() })
        .select()
        .single()

      if (error) throw error
      if (data) {
        onItineraryChange(data.id)
        setShowCreateItinerary(false)
        setNewItineraryName('')
      }
    } catch (error) {
      console.error('Error creating itinerary:', error)
      alert("That plan couldn't be started. Try again.")
    } finally {
      setCreatingItinerary(false)
    }
  }

  const displayTitle = displayExperienceTitle(item)

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-[60] p-4"
      onClick={handleBackdropClick}
    >
      <div className="bg-white rounded-t-2xl md:rounded-2xl max-w-md w-full max-h-[90vh] overflow-hidden shadow-xl flex flex-col">
        <div className="p-5 border-b border-gray-200 flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">{modalTitle}</h2>
            <p className="text-sm text-gray-600 mt-1 line-clamp-1">{displayTitle}</p>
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

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Plan</label>
            <div className="space-y-2">
              <select
                value={selectedItineraryId || ''}
                onChange={(e) => onItineraryChange(e.target.value || null)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-sky-400 focus:border-sky-400 bg-white"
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
                      if (e.key === 'Enter' && newItineraryName.trim()) handleCreateItinerary()
                    }}
                    placeholder="Plan name"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-sky-400 focus:border-sky-400"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleCreateItinerary}
                      disabled={!newItineraryName.trim() || creatingItinerary}
                      className="flex-1 px-4 py-2 text-sm font-medium bg-accent text-white rounded-full hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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

        <div className="border-t border-gray-200 p-5 bg-gray-50">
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
              className="flex-1 bg-accent text-white py-3 px-4 rounded-full font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (removingFromTrip ? 'Removing…' : 'Saving…') : saveLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

