import Link from 'next/link'
import type { ReactNode } from 'react'
import type { EditorialImage } from '@/lib/discover/editorial-images'

export function InspirationRail({
  title,
  subtitle,
  children,
  href,
  hrefLabel = 'See all →',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  href?: string
  hrefLabel?: string
}) {
  return (
    <section className="max-w-[1180px] mx-auto px-5 sm:px-8" aria-label={title}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[26px] sm:text-[34px] leading-[1.1] font-semibold tracking-[-0.02em]">{title}</h2>
          {subtitle ? <p className="mt-1.5 text-mist-muted">{subtitle}</p> : null}
        </div>
        {href ? (
          <Link href={href} className="shrink-0 text-sm font-medium text-sky-300 hover:text-sky-200">
            {hrefLabel}
          </Link>
        ) : null}
      </div>
      <div className="-mx-5 sm:-mx-8 overflow-x-auto pb-2 [scrollbar-width:thin]">
        <div className="flex gap-4 px-5 sm:px-8 min-w-min">{children}</div>
      </div>
    </section>
  )
}

export function MoodTile({
  href,
  title,
  image,
  large = false,
}: {
  href: string
  title: string
  image: EditorialImage
  large?: boolean
}) {
  return (
    <Link
      href={href}
      className={`group relative shrink-0 overflow-hidden rounded-[22px] border border-night-700 ${
        large ? 'h-[280px] w-[280px] sm:h-[320px] sm:w-[340px]' : 'h-[220px] w-[180px] sm:h-[240px] sm:w-[200px]'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        alt={image.alt}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.04]"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <p className={`font-semibold text-mist ${large ? 'text-xl' : 'text-[17px]'}`}>{title}</p>
      </div>
    </Link>
  )
}

export function AdventurePanel({
  href,
  title,
  body,
  image,
}: {
  href: string
  title: string
  body: string
  image: EditorialImage
}) {
  return (
    <Link
      href={href}
      className="group relative block overflow-hidden rounded-[22px] border border-night-700 min-h-[280px] sm:min-h-[320px]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        alt={image.alt}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-slow ease-out group-hover:scale-[1.03]"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/45 to-night-950/10" />
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
        <h3 className="text-[22px] sm:text-[26px] font-semibold leading-tight text-mist">{title}</h3>
        <p className="mt-1.5 text-sm sm:text-base text-mist/85">{body}</p>
      </div>
    </Link>
  )
}
