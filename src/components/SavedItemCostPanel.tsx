'use client'

import { useEffect, useState } from 'react'
import CostCalculator from '@/components/CostCalculator'
import { toRequestBody } from '@/lib/costing/form'
import { seedForSavedItem, type SavedItemCostSource } from '@/lib/costing/saved-item'
import type { CostEstimate, CostEstimateInput } from '@/lib/costing/types'
import { formatGbp } from '@/lib/costing/currency'
import { fetchCanonicalBaselineForSavedItem } from '@/lib/experiences/repository'
import { createClient } from '@/lib/supabase/client'
import type { TravelProfile } from '@/lib/travel-profile'

interface Loaded {
  initial: CostEstimateInput
  basis: string
}

type PriceSuggestion = {
  adultTicketPence: number
  sourceUrl: string
  note: string | null
}

/**
 * "Estimate my visit" for an experience you have saved.
 * Collapsed by default. Get price runs enrich on demand and asks for confirm.
 */
export default function SavedItemCostPanel({
  itemId,
  title,
  source,
  onSaved,
}: {
  itemId: string
  title: string
  source: SavedItemCostSource
  /** Called after a successful save so the host can refresh trip totals without leaving the page. */
  onSaved?: (input: CostEstimateInput) => void
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [costOpen, setCostOpen] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [priceMessage, setPriceMessage] = useState<string | null>(null)
  const [priceSuggestion, setPriceSuggestion] = useState<PriceSuggestion | null>(null)
  const [calcKey, setCalcKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const supabase = createClient()
      let profile: TravelProfile | null = null
      try {
        const response = await fetch('/api/travel-profile')
        if (response.ok) profile = ((await response.json()).profile as TravelProfile | null) ?? null
      } catch {
        // No profile still allows a manual estimate.
      }

      let saved: CostEstimateInput | null = null
      try {
        const { data, error } = await supabase
          .from('cost_scenarios')
          .select('inputs')
          .eq('saved_item_id', itemId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (!error && data?.inputs && typeof data.inputs === 'object') saved = data.inputs as CostEstimateInput
      } catch {
        // Saved estimates need the costing migration. Without it we start from the profile.
      }

      if (cancelled) return
      if (saved) {
        setLoaded({ initial: saved, basis: 'Your last saved estimate for this place.' })
        return
      }

      const canonicalBaseline =
        source.canonicalBaseline ??
        (source.experience_id
          ? await fetchCanonicalBaselineForSavedItem(
              supabase,
              source.experience_id,
              source.experience_occurrence_id ?? null
            )
          : null)

      if (cancelled) return
      const seed = seedForSavedItem({ ...source, canonicalBaseline }, profile)

      if (
        profile?.originLatitude != null &&
        profile.originLongitude != null &&
        source.latitude != null &&
        source.longitude != null
      ) {
        try {
          const routeResponse = await fetch('/api/routes/estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              origin: { lat: profile.originLatitude, lng: profile.originLongitude },
              destination: { lat: source.latitude, lng: source.longitude },
              originLabel: profile.originPostcode || profile.originTown,
            }),
          })
          if (routeResponse.ok) {
            const routeBody = await routeResponse.json()
            const oneWay = routeBody.route?.oneWayMiles
            if (routeBody.route?.source === 'google_routes' && typeof oneWay === 'number') {
              if (cancelled) return
              setLoaded({
                initial: {
                  ...seed.input,
                  distanceMiles: oneWay,
                  distanceIsReturn: false,
                  routeSource: 'google_routes',
                  fieldStatus: { ...seed.input.fieldStatus, travel: 'calculated' },
                },
                basis: `${seed.basis} Live road distance from Google Routes.`,
              })
              return
            }
          }
        } catch {
          // Keep the estimated road distance.
        }
      }

      if (cancelled) return
      setLoaded({ initial: seed.input, basis: seed.basis })
    }

    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    itemId,
    source.latitude,
    source.longitude,
    source.experience_kind,
    source.experience_id,
    source.experience_occurrence_id,
  ])

  async function save(input: CostEstimateInput, _estimate: CostEstimate): Promise<string> {
    const response = await fetch('/api/costs/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...toRequestBody(input), savedItemId: itemId, save: true }),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) return typeof body.error === 'string' ? body.error : "That didn't work. Try again."
    if (body.scenarioId) {
      onSaved?.(input)
      return 'Saved with this place.'
    }
    return typeof body.warning === 'string' ? body.warning : 'The estimate is shown here. It is not saved yet.'
  }

  async function lookupPrice() {
    setLookingUp(true)
    setPriceMessage(null)
    setPriceSuggestion(null)
    setCostOpen(true)
    try {
      const res = await fetch(`/api/saved-items/${itemId}/enrich`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'price' }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setPriceMessage(typeof body.error === 'string' ? body.error : "Couldn't find a price. You can add it yourself.")
        return
      }
      const suggestion = body.suggestions?.price as PriceSuggestion | null | undefined
      if (suggestion?.adultTicketPence != null && suggestion.sourceUrl) {
        setPriceSuggestion(suggestion)
        setPriceMessage(body.message || 'Found a price. Confirm to use it.')
      } else {
        setPriceMessage(body.message || "Couldn't find a price. You can add it yourself.")
      }
    } catch {
      setPriceMessage("Couldn't find a price. You can add it yourself.")
    } finally {
      setLookingUp(false)
    }
  }

  function acceptPrice() {
    if (!loaded || !priceSuggestion) return
    setLoaded({
      initial: {
        ...loaded.initial,
        adultTicketPence: priceSuggestion.adultTicketPence,
        fieldStatus: { ...loaded.initial.fieldStatus, tickets: 'estimated' },
      },
      basis: priceSuggestion.note
        ? `${loaded.basis} Entry from ${priceSuggestion.sourceUrl}. ${priceSuggestion.note}`
        : `${loaded.basis} Entry from ${priceSuggestion.sourceUrl}.`,
    })
    setCalcKey((k) => k + 1)
    setPriceSuggestion(null)
    setPriceMessage('Added. Save the estimate when you are happy with it.')
  }

  const summaryTicket =
    loaded?.initial.adultTicketPence != null
      ? formatGbp(loaded.initial.adultTicketPence)
      : null

  return (
    <div id="cost" className="scroll-mt-20 border border-[color:var(--border-subtle)] rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setCostOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-sm font-medium text-[color:var(--text-primary)] bg-[color:var(--bg-inset)] hover:bg-[color:var(--neutral-200)] transition-colors"
        aria-expanded={costOpen}
      >
        <span className="min-w-0 truncate text-left">
          Cost
          <span className="ml-2 font-normal text-[color:var(--text-tertiary)]">
            {summaryTicket ? `Entry about ${summaryTicket}` : 'Estimate your visit'}
          </span>
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-[color:var(--text-tertiary)] transition-transform ${costOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {costOpen && (
        <div className="p-4 space-y-4 border-t border-[color:var(--border-subtle)] bg-[color:var(--surface)]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void lookupPrice()}
              disabled={lookingUp}
              className="inline-flex items-center rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {lookingUp ? 'Looking up…' : 'Get price'}
            </button>
            <p className="text-xs text-[color:var(--text-tertiary)]">
              Looks up a typical entry price when it can. You confirm before it is used.
            </p>
          </div>

          {priceMessage ? (
            <p className="text-sm text-[color:var(--text-secondary)]" role="status">
              {priceMessage}
            </p>
          ) : null}

          {priceSuggestion ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[color:var(--text-primary)]">
                  Entry about {formatGbp(priceSuggestion.adultTicketPence)}
                </p>
                {priceSuggestion.note ? (
                  <p className="text-xs text-[color:var(--text-secondary)] mt-0.5">{priceSuggestion.note}</p>
                ) : null}
                <a
                  href={priceSuggestion.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-sky-700 hover:underline mt-0.5 inline-block truncate max-w-[240px]"
                >
                  Source
                </a>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={acceptPrice}
                  className="rounded-full bg-sky-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-600"
                >
                  Use this
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPriceSuggestion(null)
                    setPriceMessage(null)
                  }}
                  className="rounded-full border border-[color:var(--border-default)] px-3.5 py-1.5 text-xs font-medium text-[color:var(--text-secondary)]"
                >
                  Skip
                </button>
              </div>
            </div>
          ) : null}

          {!loaded ? (
            <section className="rounded-2xl border border-[color:var(--border-subtle)] bg-[color:var(--bg-inset)] p-4" aria-busy="true">
              <p className="text-sm text-[color:var(--text-tertiary)]">Getting your figures ready…</p>
            </section>
          ) : (
            <CostCalculator
              key={`${itemId}-${calcKey}`}
              tone="app"
              title={title}
              initial={loaded.initial}
              basisNote={loaded.basis}
              onSave={save}
              saveLabel="Save this estimate"
            />
          )}
        </div>
      )}
    </div>
  )
}
