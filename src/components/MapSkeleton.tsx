/** Calm placeholder laid over a map while it loads. */
export default function MapSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading the map"
      className="landing-shimmer absolute inset-0 z-[500] bg-night-800 bg-[linear-gradient(110deg,transparent_35%,rgba(255,255,255,0.06)_50%,transparent_65%)]"
    />
  )
}
