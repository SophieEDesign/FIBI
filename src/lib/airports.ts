/** Common UK (and nearby) airports people actually fly from. Stored as IATA codes. */
export interface AirportOption {
  code: string
  name: string
  city: string
}

export const PREFERRED_AIRPORT_OPTIONS: AirportOption[] = [
  { code: 'LHR', name: 'Heathrow', city: 'London' },
  { code: 'LGW', name: 'Gatwick', city: 'London' },
  { code: 'STN', name: 'Stansted', city: 'London' },
  { code: 'LTN', name: 'Luton', city: 'London' },
  { code: 'LCY', name: 'City', city: 'London' },
  { code: 'SEN', name: 'Southend', city: 'London' },
  { code: 'MAN', name: 'Manchester', city: 'Manchester' },
  { code: 'BHX', name: 'Birmingham', city: 'Birmingham' },
  { code: 'EDI', name: 'Edinburgh', city: 'Edinburgh' },
  { code: 'GLA', name: 'Glasgow', city: 'Glasgow' },
  { code: 'BRS', name: 'Bristol', city: 'Bristol' },
  { code: 'BFS', name: 'Belfast International', city: 'Belfast' },
  { code: 'BHD', name: 'George Best Belfast City', city: 'Belfast' },
  { code: 'NCL', name: 'Newcastle', city: 'Newcastle' },
  { code: 'LPL', name: 'Liverpool John Lennon', city: 'Liverpool' },
  { code: 'EMA', name: 'East Midlands', city: 'East Midlands' },
  { code: 'LBA', name: 'Leeds Bradford', city: 'Leeds' },
  { code: 'SOU', name: 'Southampton', city: 'Southampton' },
  { code: 'CWL', name: 'Cardiff', city: 'Cardiff' },
  { code: 'ABZ', name: 'Aberdeen', city: 'Aberdeen' },
  { code: 'INV', name: 'Inverness', city: 'Inverness' },
  { code: 'EXT', name: 'Exeter', city: 'Exeter' },
  { code: 'NWI', name: 'Norwich', city: 'Norwich' },
  { code: 'BOH', name: 'Bournemouth', city: 'Bournemouth' },
  { code: 'DSA', name: 'Doncaster Sheffield', city: 'Doncaster' },
  { code: 'HUY', name: 'Humberside', city: 'Humberside' },
  { code: 'MME', name: 'Teesside', city: 'Teesside' },
  { code: 'DUB', name: 'Dublin', city: 'Dublin' },
  { code: 'AMS', name: 'Schiphol', city: 'Amsterdam' },
  { code: 'CDG', name: 'Charles de Gaulle', city: 'Paris' },
]

const byCode = new Map(PREFERRED_AIRPORT_OPTIONS.map((a) => [a.code, a]))

export function airportLabel(code: string): string {
  const airport = byCode.get(code.toUpperCase())
  if (!airport) return code
  return `${airport.city} ${airport.name} (${airport.code})`
}

export function airportShortLabel(code: string): string {
  const airport = byCode.get(code.toUpperCase())
  if (!airport) return code
  return `${airport.name} (${airport.code})`
}
