/**
 * Calm travel photo montage for the Discover hero.
 * Place-accurate editorial images, soft motion, no chrome.
 */
const FRAMES = [
  {
    src: '/editorial/places/durdle-door.jpg',
    alt: 'Durdle Door on the Dorset coast',
    className:
      'left-[-8%] top-[8%] h-[78%] w-[42%] -rotate-[4deg] sm:left-[-2%] sm:w-[28%]',
    delay: '0s',
  },
  {
    src: '/editorial/places/bath.jpg',
    alt: 'The Roman Baths in Bath',
    className:
      'left-[28%] top-[-4%] h-[72%] w-[38%] rotate-[3deg] sm:left-[22%] sm:top-[2%] sm:w-[24%]',
    delay: '0.4s',
  },
  {
    src: '/editorial/places/cornwall-coast.jpg',
    alt: 'Cornwall coastline in soft light',
    className:
      'right-[18%] top-[12%] hidden h-[70%] w-[26%] -rotate-[2deg] sm:block',
    delay: '0.8s',
  },
  {
    src: '/editorial/places/newquay.jpg',
    alt: 'Surfers on Fistral Beach, Newquay',
    className:
      'right-[-10%] top-[4%] h-[82%] w-[46%] rotate-[5deg] sm:right-[-1%] sm:w-[30%]',
    delay: '1.2s',
  },
  {
    src: '/editorial/places/cotswolds-bibury.jpg',
    alt: 'Arlington Row in the Cotswolds',
    className:
      'left-[48%] bottom-[-18%] hidden h-[48%] w-[22%] rotate-[2deg] sm:block lg:left-[46%]',
    delay: '0.6s',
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

      {/* Soft brand wash + readable fade into the night UI */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(56,189,248,0.14),transparent_45%),radial-gradient(ellipse_at_85%_10%,rgba(168,85,247,0.12),transparent_40%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-night-950/30 via-night-950/20 to-night-950/95" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-night-950 via-night-950/70 to-transparent" />
    </div>
  )
}
