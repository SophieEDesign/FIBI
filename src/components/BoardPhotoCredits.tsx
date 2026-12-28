import { boardPhotoCredits } from '@/lib/board-photo-credits'

import { PlansIcon } from '@/components/CalendarView/icons'
import { focusRing } from '@/components/CalendarView/styles'

const linkClass = 'underline underline-offset-2 hover:text-[color:var(--text-primary)]'

export default function BoardPhotoCredits({
  urls,
  showsMaps = false,
}: {
  urls: Array<string | null | undefined>
  showsMaps?: boolean
}) {
  const credits = boardPhotoCredits(urls)
  const photos = credits.photos
  const hasMaps = credits.hasMaps || showsMaps
  if (photos.length === 0 && !hasMaps) return null

  return (
    <details className="group mt-4 text-xs leading-relaxed text-secondary">
      <summary
        className={`inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg hover:text-[color:var(--text-primary)] [&::-webkit-details-marker]:hidden ${focusRing}`}
      >
        Photo credits
        <PlansIcon name="chevron" className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
      </summary>
      {photos.length > 0 ? <p className="mb-1.5">Photos are cropped to fit.</p> : null}
      <ul className="space-y-1" aria-label="Photo credits">
        {photos.map((credit) => (
          <li key={credit.key}>
            {credit.label}: Photo by {credit.author} /{' '}
            {credit.sourceUrl ? (
              <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {credit.source}
              </a>
            ) : (
              credit.source
            )}{' '}
            /{' '}
            {credit.licenseUrl ? (
              <a href={credit.licenseUrl} target="_blank" rel="license noopener noreferrer" className={linkClass}>
                {credit.license}
              </a>
            ) : (
              credit.license
            )}
          </li>
        ))}
        {hasMaps ? (
          <li>
            Map thumbnails &copy;{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              OpenStreetMap contributors
            </a>
          </li>
        ) : null}
      </ul>
    </details>
  )
}
