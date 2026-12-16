'use client'

import { FormEvent, useEffect, useState } from 'react'
import { airportShortLabel, PREFERRED_AIRPORT_OPTIONS } from '@/lib/airports'
import { penceToPoundsInput, poundsToPence } from '@/lib/costing/currency'
import type { FuelType } from '@/lib/costing/types'
import type { TransportPreference, TravelProfile } from '@/lib/travel-profile'

const inputClass =
  'w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-transparent disabled:opacity-50'

const MAX_AIRPORTS = 6

function moneyOrNull(value: string): number | null | 'invalid' {
  return poundsToPence(value)
}

export default function TravelProfileForm() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [town, setTown] = useState('')
  const [postcode, setPostcode] = useState('')
  const [adults, setAdults] = useState('2')
  const [childAges, setChildAges] = useState<number[]>([])
  const [transport, setTransport] = useState<TransportPreference>('car')
  const [fuelType, setFuelType] = useState<FuelType>('petrol')
  const [mpg, setMpg] = useState('')
  const [kwh, setKwh] = useState('')
  const [fuelPrice, setFuelPrice] = useState('')
  const [electricityPrice, setElectricityPrice] = useState('')
  const [vehicles, setVehicles] = useState('1')
  const [food, setFood] = useState('')
  const [airports, setAirports] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const response = await fetch('/api/travel-profile')
        const body = await response.json()
        if (cancelled) return
        if (response.status === 503) {
          setUnavailable(true)
          return
        }
        if (!response.ok) {
          setError(body.error || "That didn't work. Try again.")
          return
        }
        const profile = body.profile as TravelProfile | null
        if (!profile) return
        setTown(profile.originTown ?? '')
        setPostcode(profile.originPostcode ?? '')
        setAdults(String(profile.adults))
        setChildAges(profile.childAges)
        setTransport(profile.transportPreference)
        setFuelType(profile.vehicleFuelType)
        setMpg(profile.vehicleMpg == null ? '' : String(profile.vehicleMpg))
        setKwh(profile.vehicleKwhPer100km == null ? '' : String(profile.vehicleKwhPer100km))
        setFuelPrice(penceToPoundsInput(profile.fuelPricePencePerLitre))
        setElectricityPrice(penceToPoundsInput(profile.electricityPricePencePerKwh))
        setVehicles(String(profile.vehicleCount))
        setFood(penceToPoundsInput(profile.foodAllowancePence))
        setAirports(profile.preferredAirports.map((code) => code.toUpperCase()))
      } catch {
        if (!cancelled) setError("That didn't work. Try again.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  function setChildCount(count: number) {
    setChildAges((prev) => {
      if (count <= prev.length) return prev.slice(0, count)
      return [...prev, ...Array.from({ length: count - prev.length }, () => 5)]
    })
  }

  function toggleAirport(code: string) {
    setAirports((prev) => {
      if (prev.includes(code)) return prev.filter((c) => c !== code)
      if (prev.length >= MAX_AIRPORTS) return prev
      return [...prev, code]
    })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setMessage(null)

    const fuelPence = moneyOrNull(fuelPrice)
    const electricityPence = moneyOrNull(electricityPrice)
    const foodPence = moneyOrNull(food)
    if (fuelPence === 'invalid' || electricityPence === 'invalid' || foodPence === 'invalid') {
      setError('Enter prices in pounds, such as 1.40.')
      setSaving(false)
      return
    }

    try {
      const response = await fetch('/api/travel-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: 'Home',
          originTown: town,
          originPostcode: postcode,
          adults: Number(adults),
          childAges,
          transportPreference: transport,
          vehicleFuelType: fuelType,
          vehicleMpg: mpg.trim() ? Number(mpg) : null,
          vehicleKwhPer100km: kwh.trim() ? Number(kwh) : null,
          fuelPricePencePerLitre: fuelPence,
          electricityPricePencePerKwh: electricityPence,
          vehicleCount: Number(vehicles),
          foodAllowancePence: foodPence,
          preferredAirports: airports,
          preferredStations: [],
          preferredPorts: [],
        }),
      })
      const body = await response.json()
      if (response.status === 503) {
        setUnavailable(true)
        setError(body.error)
        return
      }
      if (!response.ok) {
        setError(body.error || "That didn't work. Try again.")
        return
      }
      const profile = body.profile as TravelProfile
      setPostcode(profile.originPostcode ?? postcode)
      setMessage(
        profile.originPostcode && profile.originLatitude == null
          ? 'Saved. The postcode could not be located, so distance still needs to be entered by hand.'
          : 'Home profile saved.'
      )
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  async function onClear() {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const response = await fetch('/api/travel-profile', { method: 'DELETE' })
      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "That didn't work. Try again.")
        return
      }
      setTown('')
      setPostcode('')
      setChildAges([])
      setMpg('')
      setKwh('')
      setFuelPrice('')
      setElectricityPrice('')
      setFood('')
      setAirports([])
      setMessage('Home profile cleared.')
    } catch {
      setError("That didn't work. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="bg-white rounded-xl p-4 md:p-6 mb-4 shadow-sm">
      <h2 className="text-base md:text-lg font-semibold text-gray-900 mb-1">Home</h2>
      <p className="text-sm text-gray-500 mb-4">
        Where you usually start, and who you go with. A postcode is enough. We do not need a street address.
      </p>

      {loading ? (
        <p className="text-sm text-gray-500">Loading your home profile…</p>
      ) : (
        <>
      {unavailable ? (
        <p className="text-sm text-gray-600 mb-3">
          Saving a home profile needs the new database migration on this project. You can still type a distance when you estimate a cost.
        </p>
      ) : null}
      {error ? (
        <p className="mb-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mb-3 text-sm text-gray-700" role="status">
          {message}
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="origin-town" className="block text-sm font-medium text-gray-700 mb-1">
            Town
          </label>
          <input id="origin-town" value={town} onChange={(e) => setTown(e.target.value)} className={inputClass} autoComplete="address-level2" />
        </div>
        <div>
          <label htmlFor="origin-postcode" className="block text-sm font-medium text-gray-700 mb-1">
            Postcode
          </label>
          <input id="origin-postcode" value={postcode} onChange={(e) => setPostcode(e.target.value)} className={inputClass} autoComplete="postal-code" inputMode="text" placeholder="SW1A 1AA" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="adults" className="block text-sm font-medium text-gray-700 mb-1">
              Adults
            </label>
            <input id="adults" type="number" min={0} max={30} value={adults} onChange={(e) => setAdults(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="child-count" className="block text-sm font-medium text-gray-700 mb-1">
              Children
            </label>
            <select
              id="child-count"
              value={childAges.length}
              onChange={(e) => setChildCount(Number(e.target.value))}
              className={inputClass}
            >
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>
        {childAges.length > 0 ? (
          <div>
            <p className="block text-sm font-medium text-gray-700 mb-1">Children&apos;s ages</p>
            <div className="flex flex-wrap gap-2">
              {childAges.map((age, index) => (
                <select
                  key={index}
                  aria-label={`Age of child ${index + 1}`}
                  value={age}
                  onChange={(e) =>
                    setChildAges((prev) => prev.map((a, i) => (i === index ? Number(e.target.value) : a)))
                  }
                  className={`${inputClass} !w-28`}
                >
                  {Array.from({ length: 18 }, (_, n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'Under 1' : `${n}`}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">Ages only. Names are not needed.</p>
          </div>
        ) : null}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="transport" className="block text-sm font-medium text-gray-700 mb-1">
              Usual travel
            </label>
            <select id="transport" value={transport} onChange={(e) => setTransport(e.target.value as TransportPreference)} className={inputClass}>
              <option value="car">Car</option>
              <option value="train">Train</option>
              <option value="mixed">A mix</option>
              <option value="other">Something else</option>
            </select>
          </div>
          <div>
            <label htmlFor="vehicles" className="block text-sm font-medium text-gray-700 mb-1">
              Vehicles
            </label>
            <input id="vehicles" type="number" min={1} max={10} value={vehicles} onChange={(e) => setVehicles(e.target.value)} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="fuel-type" className="block text-sm font-medium text-gray-700 mb-1">
            Fuel
          </label>
          <select id="fuel-type" value={fuelType} onChange={(e) => setFuelType(e.target.value as FuelType)} className={inputClass}>
            <option value="petrol">Petrol</option>
            <option value="diesel">Diesel</option>
            <option value="hybrid">Hybrid</option>
            <option value="ev">Electric</option>
            <option value="other">Other</option>
          </select>
        </div>
        {fuelType !== 'ev' ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mpg" className="block text-sm font-medium text-gray-700 mb-1">
                Miles per gallon
              </label>
              <input id="mpg" value={mpg} onChange={(e) => setMpg(e.target.value)} className={inputClass} inputMode="decimal" placeholder="40" />
              <p className="text-xs text-gray-500 mt-1">UK gallons, not US.</p>
            </div>
            <div>
              <label htmlFor="fuel-price" className="block text-sm font-medium text-gray-700 mb-1">
                Fuel, £ per litre
              </label>
              <input id="fuel-price" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} className={inputClass} inputMode="decimal" placeholder="1.40" />
            </div>
          </div>
        ) : null}
        {fuelType === 'ev' || fuelType === 'hybrid' ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="kwh" className="block text-sm font-medium text-gray-700 mb-1">
                kWh per 100 km
              </label>
              <input id="kwh" value={kwh} onChange={(e) => setKwh(e.target.value)} className={inputClass} inputMode="decimal" />
            </div>
            <div>
              <label htmlFor="elec-price" className="block text-sm font-medium text-gray-700 mb-1">
                Electricity, £ per kWh
              </label>
              <input id="elec-price" value={electricityPrice} onChange={(e) => setElectricityPrice(e.target.value)} className={inputClass} inputMode="decimal" placeholder="0.30" />
            </div>
          </div>
        ) : null}
        <div>
          <label htmlFor="food-allowance" className="block text-sm font-medium text-gray-700 mb-1">
            Food allowance, £ per person per day
          </label>
          <input id="food-allowance" value={food} onChange={(e) => setFood(e.target.value)} className={inputClass} inputMode="decimal" placeholder="15" />
        </div>
        <div>
          <p id="airports-label" className="block text-sm font-medium text-gray-700 mb-1">
            Preferred airports
          </p>
          <p className="text-xs text-gray-500 mb-2">
            Pick up to {MAX_AIRPORTS}. Names first — you do not need to remember the codes.
          </p>
          {airports.length > 0 ? (
            <div className="flex flex-wrap gap-2 mb-2">
              {airports.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => toggleAirport(code)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-fibi-brand-soft px-3 py-1 text-sm text-charcoal hover:bg-[color:var(--neutral-200)]"
                >
                  {airportShortLabel(code)}
                  <span aria-hidden className="text-mist-muted">
                    ×
                  </span>
                  <span className="sr-only">Remove {airportShortLabel(code)}</span>
                </button>
              ))}
            </div>
          ) : null}
          <select
            aria-labelledby="airports-label"
            value=""
            disabled={airports.length >= MAX_AIRPORTS}
            onChange={(e) => {
              const code = e.target.value
              if (code) toggleAirport(code)
            }}
            className={inputClass}
          >
            <option value="">
              {airports.length >= MAX_AIRPORTS ? 'Maximum selected' : 'Add an airport…'}
            </option>
            {PREFERRED_AIRPORT_OPTIONS.filter((a) => !airports.includes(a.code)).map((airport) => (
              <option key={airport.code} value={airport.code}>
                {airport.city} — {airport.name} ({airport.code})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving || unavailable}
            className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-full hover:bg-accent-hover transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save home profile'}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={saving || unavailable}
            className="px-4 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            Clear
          </button>
        </div>
        <p className="text-xs text-gray-500">Estimates use these figures. They are not live fares, and they stay private.</p>
      </form>
        </>
      )}
    </section>
  )
}
