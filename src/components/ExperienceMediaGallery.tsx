import type { ExperienceMedia, ExperienceMediaLicense } from '@/types/database'

const LICENSE_LABELS: Record<ExperienceMediaLicense, string> = {
  fibi_owned: 'FIBI photo',
  public_domain: 'Public domain',
  cc0: 'CC0 1.0',
  cc_by: 'CC BY',
  cc_by_sa: 'CC BY-SA',
  editorial_permission: 'Used with permission',
  official_press: 'Official press image',
}

function formatCreditLine(media: ExperienceMedia) {
  if (media.attribution_text) return media.attribution_text
  const parts: string[] = []
  if (media.photographer_name) parts.push(`Photo by ${media.photographer_name}`)
  if (media.source_name) parts.push(media.source_name)
  return parts.join(' / ')
}

export default function ExperienceMediaGallery({
  media,
  title,
}: {
  media?: ExperienceMedia[]
  title: string
}) {
  if (!media || media.length === 0) return null
  const primary = media[0]

  return (
    <figure className="mt-6 overflow-hidden rounded-2xl border border-night-700 bg-night-800">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-night-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={primary.image_url}
          alt={primary.alt_text || title}
          className="h-full w-full object-cover"
          loading="eager"
        />
      </div>
      <figcaption className="px-4 py-2.5 text-xs text-mist-faint flex flex-wrap items-center gap-x-2 gap-y-1">
        {formatCreditLine(primary) ? (
          <span>
            {primary.source_url ? (
              <a
                href={primary.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-mist underline-offset-2 hover:underline"
              >
                {formatCreditLine(primary)}
              </a>
            ) : (
              formatCreditLine(primary)
            )}
          </span>
        ) : null}
        <span>
          {primary.license_url ? (
            <a
              href={primary.license_url}
              target="_blank"
              rel="license noopener noreferrer"
              className="hover:text-mist underline-offset-2 hover:underline"
            >
              {LICENSE_LABELS[primary.license_type] ?? primary.license_type}
            </a>
          ) : (
            LICENSE_LABELS[primary.license_type] ?? primary.license_type
          )}
        </span>
        {primary.altered_note ? <span>· {primary.altered_note}</span> : null}
      </figcaption>
    </figure>
  )
}
