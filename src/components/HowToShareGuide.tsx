'use client'

type HowToShareGuideProps = {
  /** Compact GIF for modals; full looping video on the how-to page. */
  variant?: 'gif' | 'video'
  className?: string
}

/**
 * Visual how-to for saving / sharing into Fibi.
 * Uses a short GIF in tight spaces, or the full muted looping video.
 */
export default function HowToShareGuide({
  variant = 'video',
  className = '',
}: HowToShareGuideProps) {
  const frame =
    'w-full rounded-2xl overflow-hidden border border-gray-200 bg-gray-50 shadow-soft'

  if (variant === 'gif') {
    return (
      <div className={`${frame} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/guides/how-to-share.gif"
          alt="How to share a place into Fibi: open Share, choose Fibi, and it lands in your saved places."
          className="w-full h-auto block"
          loading="lazy"
        />
      </div>
    )
  }

  return (
    <div className={`${frame} ${className}`}>
      <video
        src="/guides/how-to-save.mp4"
        poster="/guides/how-to-save-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        controls
        preload="metadata"
        className="w-full h-auto block"
        aria-label="How to save places into Fibi from TikTok, Instagram, and the web"
      />
    </div>
  )
}
