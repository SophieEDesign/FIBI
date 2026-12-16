'use client'

export type ShareePerson = {
  user_id?: string | null
  invited_email?: string | null
  full_name?: string | null
}

export function personLabel(person: ShareePerson): string {
  return person.full_name?.trim() || person.invited_email?.trim() || 'Someone'
}

export function getInitials(emailOrName: string): string {
  if (!emailOrName) return '?'
  const raw = emailOrName.includes('@') ? emailOrName.split('@')[0]! : emailOrName.trim()
  if (!raw) return '?'
  const parts = raw.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]!.charAt(0)}${parts[1]!.charAt(0)}`.toUpperCase()
  }
  return raw.slice(0, 2).toUpperCase()
}

const PALETTE = [
  'bg-fibi-brand text-white',
  'bg-orchid-400 text-white',
  'bg-indigo-800 text-white',
  'bg-mist-muted text-white',
]

function colourFor(key: string): string {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash + key.charCodeAt(i) * (i + 1)) % 997
  return PALETTE[hash % PALETTE.length]!
}

interface ShareeAvatarsProps {
  people: ShareePerson[]
  /** Max faces before a +N chip. */
  max?: number
  size?: 'sm' | 'md'
  className?: string
}

/**
 * Stacked initials for people a plan is shared with.
 */
export default function ShareeAvatars({
  people,
  max = 4,
  size = 'sm',
  className = '',
}: ShareeAvatarsProps) {
  if (people.length === 0) return null

  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  const dim = size === 'md' ? 'h-8 w-8 text-xs' : 'h-6 w-6 text-[10px]'

  return (
    <ul
      className={`flex items-center -space-x-1.5 ${className}`}
      aria-label={`Shared with ${people.map(personLabel).join(', ')}`}
    >
      {shown.map((person, index) => {
        const label = personLabel(person)
        const key = person.user_id || person.invited_email || `${label}-${index}`
        return (
          <li
            key={key}
            title={label}
            className={`relative inline-flex ${dim} items-center justify-center rounded-full border-2 border-white font-semibold tracking-tight ${colourFor(key)}`}
          >
            <span aria-hidden>{getInitials(label)}</span>
            <span className="sr-only">{label}</span>
          </li>
        )
      })}
      {extra > 0 ? (
        <li
          title={`${extra} more`}
          className={`relative inline-flex ${dim} items-center justify-center rounded-full border-2 border-white bg-gray-100 text-gray-600 font-semibold`}
        >
          +{extra}
        </li>
      ) : null}
    </ul>
  )
}
