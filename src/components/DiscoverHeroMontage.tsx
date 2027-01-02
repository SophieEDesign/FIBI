/**
 * Calm travel photo montage for the Discover hero.
 * Three natural-colour place photos, kept mainly to the right so the headline stays readable.
 */
const FRAMES = [
  {
    src: '/editorial/places/durdle-door.jpg',
    className:
      'right-[38%] top-[18%] h-[58%] w-[42%] -rotate-[3deg] sm:right-[34%] sm:top-[10%] sm:h-[74%] sm:w-[24%]',
    delay: '0s',
  },
  {
    src: '/editorial/places/cornwall-coast.jpg',
    className:
      'right-[-8%] top-[8%] h-[70%] w-[48%] rotate-[3deg] sm:right-[-2%] sm:top-[6%] sm:h-[80%] sm:w-[28%]',
    delay: '0.5s',
  },
  {
    src: '/editorial/places/cotswolds-bibury.jpg',
    className:
      'right-[12%] bottom-[-16%] hidden h-[46%] w-[24%] rotate-[2deg] sm:block',
    delay: '0.8s',
  },
] as const

export default function DiscoverHeroMontage() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden
    >
      <div className="absolute inset-0 bg-night-950" />

      {FRAMES.map((frame) => (
        <div key={frame.src} className={`absolute ${frame.className}`}>
          <div
            className="discover-montage-frame h-full w-full overflow-hidden rounded-[18px] border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
            style={{ animationDelay: frame.delay }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={frame.src}
              alt=""
              className="discover-montage-photo h-full w-full object-cover"
              loading="eager"
              decoding="async"
            />
          </div>
        </div>
      ))}

      {/* Stronger night scrim: darker on the left behind the copy, lighter on the photos. */}
      <div className="absolute inset-0 bg-night-950/75 sm:hidden" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-night-950/90 via-night-950/70 to-night-950/60 sm:block" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(56,189,248,0.10),transparent_45%)]" />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-night-950 via-night-950/80 to-transparent sm:h-36" />
    </div>
  )
}
