import { useRef, useState, type TouchEvent } from 'react'
import { Minus, Plus, X } from 'lucide-react'

type Point = { x: number; y: number }
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export default function ArticleImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 })
  const gesture = useRef<{ distance: number; scale: number; midpoint: Point; offset: Point } | null>(null)
  const drag = useRef<{ point: Point; offset: Point } | null>(null)
  const image = useRef<HTMLImageElement>(null)

  function bounded(next: Point, nextScale: number): Point {
    const rect = image.current?.getBoundingClientRect()
    const width = rect ? rect.width / scale : window.innerWidth
    const height = rect ? rect.height / scale : window.innerHeight
    return { x: clamp(next.x, -Math.max(0, (width * nextScale - window.innerWidth) / 2), Math.max(0, (width * nextScale - window.innerWidth) / 2)),
      y: clamp(next.y, -Math.max(0, (height * nextScale - window.innerHeight) / 2), Math.max(0, (height * nextScale - window.innerHeight) / 2)) }
  }
  function setZoom(next: number) {
    const value = clamp(next, 1, 5)
    setScale(value)
    setOffset(value === 1 ? { x: 0, y: 0 } : bounded(offset, value))
  }
  function onTouchStart(event: TouchEvent) {
    if (event.touches.length === 2) {
      const a = event.touches[0], b = event.touches[1]
      gesture.current = { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), scale,
        midpoint: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }, offset }
      drag.current = null
    } else if (event.touches.length === 1 && scale > 1) {
      drag.current = { point: { x: event.touches[0].clientX, y: event.touches[0].clientY }, offset }
    }
  }
  function onTouchMove(event: TouchEvent) {
    if (event.touches.length === 2 && gesture.current) {
      const a = event.touches[0], b = event.touches[1], start = gesture.current
      const next = clamp(start.scale * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / Math.max(1, start.distance), 1, 5)
      const midpoint = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
      const factor = next / start.scale
      setScale(next)
      setOffset(next === 1 ? { x: 0, y: 0 } : bounded({
        x: start.offset.x * factor + (midpoint.x - window.innerWidth / 2) * (1 - factor) + midpoint.x - start.midpoint.x,
        y: start.offset.y * factor + (midpoint.y - window.innerHeight / 2) * (1 - factor) + midpoint.y - start.midpoint.y,
      }, next))
    } else if (event.touches.length === 1 && drag.current && scale > 1) {
      setOffset(bounded({ x: drag.current.offset.x + event.touches[0].clientX - drag.current.point.x,
        y: drag.current.offset.y + event.touches[0].clientY - drag.current.point.y }, scale))
    }
  }
  return <div className="article-image-lightbox" role="dialog" aria-modal="true" aria-label="Просмотр изображения" onClick={onClose}>
    <button type="button" className="article-image-lightbox-close" aria-label="Закрыть изображение" onClick={onClose}><X size={20} /></button>
    <div className="article-image-lightbox-stage" onClick={event => event.stopPropagation()} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={event => { if (event.touches.length < 2) gesture.current = null; if (!event.touches.length) drag.current = null }} onDoubleClick={() => setZoom(scale > 1 ? 1 : 2)}>
      <img ref={image} src={src} alt={alt} draggable={false} style={{ transform: `translate3d(${offset.x}px,${offset.y}px,0) scale(${scale})` }} />
    </div>
    <div className="article-image-lightbox-controls" onClick={event => event.stopPropagation()}><button type="button" aria-label="Уменьшить" disabled={scale <= 1} onClick={() => setZoom(scale - .5)}><Minus size={18}/></button><span>{Math.round(scale * 100)}%</span><button type="button" aria-label="Увеличить" disabled={scale >= 5} onClick={() => setZoom(scale + .5)}><Plus size={18}/></button></div>
  </div>
}
