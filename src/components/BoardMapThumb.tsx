import { MAP_THUMB_WINDOW, type MapThumb } from '@/lib/board-place-image'

const tileSize = `${(256 / MAP_THUMB_WINDOW) * 100}%`

export default function BoardMapThumb({ map }: { map: MapThumb }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-[color:var(--bg-inset)]">
      {map.tiles.map((tile) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={tile.src}
          src={tile.src}
          alt=""
          loading="lazy"
          className="absolute max-w-none"
          style={{ left: `${tile.left}%`, top: `${tile.top}%`, width: tileSize, height: tileSize }}
        />
      ))}
      <span className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-400" />
    </div>
  )
}
