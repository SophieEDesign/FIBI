'use client'

import { useEffect, useState } from 'react'
import { formatGbp, penceToPoundsInput, poundsToPence, type CostEstimate, type FoodMode, type FuelType } from '@/lib/costing'
import type { TravelProfile } from '@/lib/travel-profile'

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-400 focus:border-transparent text-gray-900 bg-white'

function lineAmount(line: CostEstimate['lines'][number]): string {
  if (line.optional && line.lowPence == null) return 'Not included'
  if (!line.complete || line.lowPence == null) return 'Unknown'
  return formatGbp(line.lowPence)
}

export default function CostEstimateCard({
  savedItemId,
  placeLabel,
}: {
  savedItemId: string
  placeLabel: string
}) {
  const [miles, setMiles] = useState('')
  const [adults, setAdults] = useState('2')
  const [childAges, setChildAges] = useState('')
  const [vehicles, setVehicles] = useState('1')
  const [fuelType, setFuelType] = useState<FuelType>('petrol')
  const [mpg, setMpg] = useState('')
  const [kwh, setKwh] = useState('')
  const [fuelPrice, setFuelPrice] = useState('')
  const [electricityPrice, setElectricityPrice] = useState('')
  const [adultTicket, setAdultTicket] = useState('')
  const [childTicket, setChildTicket] = useState('')
  const [parking, setParking] = useState('')
  const [tolls, setTolls] = useState('')
  const [foodMode, setFoodMode] = useState<FoodMode>('group_total')
  const [foodGroup, setFoodGroup] = useState('')
  const [foodAllowance, setFoodAllowance] = useState('')
  const [estimate, setEstimate] = useState<CostEstimate | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [savedNote, setSavedNote] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadProfile() {
      try {
        const response = await fetch('/api/travel-profile')
        if (!response.ok) return
        const body = await response.json()
        const profile = body.profile as TravelProfile | null
        if (!profile || cancelled) return
        setAdults(String(profile.adults))
        setChildAges(profile.childAges.join(', '))
        setVehicles(String(profile.vehicleCount))
        setFuelType(profile.vehicleFuelType)
        setMpg(profile.vehicleMpg == null ? '' : String(profile.vehicleMpg))
        setKwh(profile.vehicleKwhPer100km == null ? '' : String(profile.vehicleKwhPer100km))
        setFuelPrice(penceToPoundsInput(profile.fuelPricePencePerLitre))
        setElectricityPrice(penceToPoundsInput(profile.electricityPricePencePerKwh))
        if (profile.foodAllowancePence != null) {
          setFoodMode('allowance')
          setFoodAllowance(penceToPoundsInput(profile.foodAllowancePence))
        }
      } catch {
        // A missing profile still allows a manual estimate.
      }
    }
    loadProfile()
    return () => {
      cancelled = true
    }
  }, [])

  function money(value: string, label: string): number | null {
    const parsed = poundsToPence(value)
    if (parsed === 'invalid') {
      throw new Error(`Enter ${label} in pounds, such as 10 or 10.50.`)
    }
    return parsed
  }

  async function submit(save: boolean) {
    setBusy(true)
    setError(null)
    setWarning(null)
    if (!save) setSavedNote(null)
    try {
      const ages = childAges
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => Number(part))
      const response = await fetch('/api/costs/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          savedItemId,
          save,
          adults: Number(adults),
          childAges: ages,
          nights: 0,
          distanceIsReturn: true,
          distanceMiles: miles.trim() ? Number(miles) : null,
          routeSource: 'manual',
          fuelType,
          imperialMpg: mpg.trim() ? Number(mpg) : null,
          kwhPer100km: kwh.trim() ? Number(kwh) : null,
          fuelPricePencePerLitre: money(fuelPrice, 'the fuel price'),
          electricityPricePencePerKwh: money(electricityPrice, 'the electricity price'),
          vehicles: Number(vehicles),
          parkingPence: money(parking, 'parking'),
          tollsPence: money(tolls, 'tolls'),
          adultTicketPence: money(adultTicket, 'the adult ticket'),
          childTicketPence: money(childTicket, 'the child ticket'),
          foodMode,
          foodPencePerPersonPerDay: money(foodAllowance, 'the food allowance'),
          foodGroupTotalPence: money(foodGroup, 'the food total'),
          rooms: null,
          accommodationPencePerNight: null,
        }),
      })
      const body = await response.json()
      if (!response.ok) {
        setError(body.error || "That didn't work. Try again.")
        return
      }
      setEstimate(body.estimate as CostEstimate)
      if (body.warning) setWarning(body.warning)
      if (save && body.scenarioId) setSavedNote('Estimate saved on this experience.')
      if (save && !body.scenarioId) setSavedNote(body.warning || 'The estimate is shown here. It is not saved yet.')
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-gray-50 p-4" aria-labelledby="cost-heading">
      <h3 id="cost-heading" className="text-base font-semibold text-gray-900">
        What would it cost?
      </h3>
      <p className="text-sm text-gray-500 mt-1 mb-4">
        An estimate for {placeLabel}, from home. Enter what you know. Unknown is not free, and this is not a live fare.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="return-miles" className="block text-sm font-medium text-gray-700 mb-1">
            Return miles
          </label>
          <input id="return-miles" value={miles} onChange={(e) => setMiles(e.target.value)} className={inputClass} inputMode="decimal" placeholder="240" />
          <p className="text-xs text-gray-500 mt-1">Type the return distance. A straight line is not used.</p>
        </div>
        <div>
          <label htmlFor="cost-adults" className="block text-sm font-medium text-gray-700 mb-1">Adults</label>
          <input id="cost-adults" type="number" min={0} max={30} value={adults} onChange={(e) => setAdults(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="cost-children" className="block text-sm font-medium text-gray-700 mb-1">Children&apos;s ages</label>
          <input id="cost-children" value={childAges} onChange={(e) => setChildAges(e.target.value)} className={inputClass} placeholder="8, 5" />
        </div>
        <div>
          <label htmlFor="cost-vehicles" className="block text-sm font-medium text-gray-700 mb-1">Vehicles</label>
          <input id="cost-vehicles" type="number" min={1} max={10} value={vehicles} onChange={(e) => setVehicles(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="cost-fuel" className="block text-sm font-medium text-gray-700 mb-1">Fuel</label>
          <select id="cost-fuel" value={fuelType} onChange={(e) => setFuelType(e.target.value as FuelType)} className={inputClass}>
            <option value="petrol">Petrol</option>
            <option value="diesel">Diesel</option>
            <option value="hybrid">Hybrid</option>
            <option value="ev">Electric</option>
            <option value="other">Other</option>
          </select>
        </div>
        {fuelType !== 'ev' ? (
          <>
            <div>
              <label htmlFor="cost-mpg" className="block text-sm font-medium text-gray-700 mb-1">Miles per gallon</label>
              <input id="cost-mpg" value={mpg} onChange={(e) => setMpg(e.target.value)} className={inputClass} inputMode="decimal" />
            </div>
            <div>
              <label htmlFor="cost-fuel-price" className="block text-sm font-medium text-gray-700 mb-1">Fuel, £ per litre</label>
              <input id="cost-fuel-price" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} className={inputClass} inputMode="decimal" />
            </div>
          </>
        ) : (
          <>
            <div>
              <label htmlFor="cost-kwh" className="block text-sm font-medium text-gray-700 mb-1">kWh per 100 km</label>
              <input id="cost-kwh" value={kwh} onChange={(e) => setKwh(e.target.value)} className={inputClass} inputMode="decimal" />
            </div>
            <div>
              <label htmlFor="cost-kwh-price" className="block text-sm font-medium text-gray-700 mb-1">Electricity, £ per kWh</label>
              <input id="cost-kwh-price" value={electricityPrice} onChange={(e) => setElectricityPrice(e.target.value)} className={inputClass} inputMode="decimal" />
            </div>
          </>
        )}
        <div>
          <label htmlFor="adult-ticket" className="block text-sm font-medium text-gray-700 mb-1">Adult ticket, £</label>
          <input id="adult-ticket" value={adultTicket} onChange={(e) => setAdultTicket(e.target.value)} className={inputClass} inputMode="decimal" placeholder="20" />
        </div>
        <div>
          <label htmlFor="child-ticket" className="block text-sm font-medium text-gray-700 mb-1">Child ticket, £</label>
          <input id="child-ticket" value={childTicket} onChange={(e) => setChildTicket(e.target.value)} className={inputClass} inputMode="decimal" placeholder="10" />
        </div>
        <div>
          <label htmlFor="parking" className="block text-sm font-medium text-gray-700 mb-1">Parking, £</label>
          <input id="parking" value={parking} onChange={(e) => setParking(e.target.value)} className={inputClass} inputMode="decimal" />
        </div>
        <div>
          <label htmlFor="tolls" className="block text-sm font-medium text-gray-700 mb-1">Tolls, £</label>
          <input id="tolls" value={tolls} onChange={(e) => setTolls(e.target.value)} className={inputClass} inputMode="decimal" placeholder="Leave blank to leave out" />
        </div>
      </div>

      <fieldset className="mt-3">
        <legend className="text-sm font-medium text-gray-700 mb-2">Food</legend>
        <div className="flex flex-col gap-2 text-sm text-gray-700">
          <label className="flex items-center gap-2">
            <input type="radio" name="food-mode" checked={foodMode === 'group_total'} onChange={() => setFoodMode('group_total')} />
            One amount for the group
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="food-mode" checked={foodMode === 'allowance'} onChange={() => setFoodMode('allowance')} />
            Daily allowance
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="food-mode" checked={foodMode === 'skip'} onChange={() => setFoodMode('skip')} />
            Leave food out
          </label>
        </div>
        {foodMode === 'group_total' ? (
          <input aria-label="Food for the group in pounds" value={foodGroup} onChange={(e) => setFoodGroup(e.target.value)} className={`${inputClass} mt-2`} inputMode="decimal" placeholder="30" />
        ) : null}
        {foodMode === 'allowance' ? (
          <input aria-label="Food allowance per person in pounds" value={foodAllowance} onChange={(e) => setFoodAllowance(e.target.value)} className={`${inputClass} mt-2`} inputMode="decimal" placeholder="15" />
        ) : null}
      </fieldset>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => submit(false)} disabled={busy} className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-full hover:bg-accent-hover disabled:opacity-50">
          {busy ? 'Working…' : 'Estimate'}
        </button>
        <button type="button" onClick={() => submit(true)} disabled={busy} className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-800 bg-white hover:bg-gray-50 disabled:opacity-50">
          Save this estimate
        </button>
      </div>

      {error ? <p className="mt-3 text-sm text-red-700" role="alert">{error}</p> : null}
      {warning ? <p className="mt-3 text-sm text-gray-600" role="status">{warning}</p> : null}
      {savedNote ? <p className="mt-3 text-sm text-gray-700" role="status">{savedNote}</p> : null}

      {estimate ? (
        <div className="mt-4 space-y-3" aria-live="polite">
          {estimate.complete && estimate.totalLowPence != null ? (
            <p className="text-lg font-semibold text-gray-900">
              Estimated total {formatGbp(estimate.totalLowPence)}
              {estimate.perPersonLowPence != null ? (
                <span className="block text-sm font-normal text-gray-500">
                  About {formatGbp(estimate.perPersonLowPence)} a person
                </span>
              ) : null}
            </p>
          ) : (
            <div>
              <p className="text-base font-semibold text-gray-900">The total is incomplete</p>
              <p className="text-sm text-gray-600">
                Known so far {formatGbp(estimate.knownLowPence)}. This is not the full cost.
              </p>
              {estimate.missing.length > 0 ? (
                <p className="text-sm text-gray-600 mt-1">Still needed: {estimate.missing.join(', ')}.</p>
              ) : null}
            </div>
          )}
          <ul className="divide-y divide-gray-200 border border-gray-200 rounded-lg bg-white">
            {estimate.lines.map((line) => (
              <li key={line.key} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                <span>
                  <span className="text-gray-900">{line.label}</span>
                  {line.note ? <span className="block text-xs text-gray-500">{line.note}</span> : null}
                </span>
                <span className="font-medium text-gray-900 whitespace-nowrap">{lineAmount(line)}</span>
              </li>
            ))}
          </ul>
          <ul className="text-xs text-gray-500 space-y-1">
            {estimate.assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
