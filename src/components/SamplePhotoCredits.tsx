import { SAMPLE_PLACES, type PhotoCredit } from '@/lib/sample-trip'

function altered(credit: PhotoCredit): string {
  if (credit.altered === 'cropped') return ' Cropped from original.'
  if (credit.altered === 'edited') return ' Edited from original.'
  return ''
}

/** Wikimedia Commons credits for the sample photos. Keep visible wherever they appear. */
export default function SamplePhotoCredits({ className = '' }: { className?: string }) {
  const credited = SAMPLE_PLACES.filter((p) => p.credit)
  if (credited.length === 0) return null

  return (
    <ul className={`space-y-1.5 text-left ${className}`} aria-label="Photo credits">
      {credited.map((p) => {
        const credit = p.credit!
        return (
          <li key={p.id}>
            <span className="opacity-80">{p.name}: </span>
            {credit.licenseUrl ? (
              <>
                Photo by {credit.photographer} / Wikimedia Commons /{' '}
                <a
                  href={credit.licenseUrl}
                  className="underline-offset-2 hover:underline"
                  rel="license noopener noreferrer"
                  target="_blank"
                >
                  {credit.license}
                </a>
                .{altered(credit)}
              </>
            ) : (
              <>
                Photo by {credit.photographer} / Wikimedia Commons / {credit.license}.{altered(credit)}
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
