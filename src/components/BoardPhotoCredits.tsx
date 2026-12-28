import { boardPhotoCredits } from '@/lib/board-photo-credits'

const linkClass = 'underline underline-offset-2 hover:text-mist'

export default function BoardPhotoCredits({ urls }: { urls: Array<string | null | undefined> }) {
  const { photos, hasMaps } = boardPhotoCredits(urls)
  if (photos.length === 0 && !hasMaps) return null

  return (
    <div className="pt-3 text-[11px] leading-relaxed text-mist-faint">
      <p className="mb-1">Photo credits. Photos are cropped to fit.</p>
      <ul className="space-y-0.5" aria-label="Photo credits">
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
    </div>
  )
}
