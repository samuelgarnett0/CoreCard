import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Maximize2, Trash2, X } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import type { CollectionCard } from '../types'
import { useStore } from '../store'
import { filesToPhotos, loadPhoto, nativeCapture } from '../lib/photos'
import { useBackHandler } from '../lib/back'
import { tap } from '../lib/util'
import { toast } from './Toasts'

type Side = 'front' | 'back' | 'other'
const SIDE_LABEL: Record<Side, string> = { front: 'Front', back: 'Back', other: 'Detail' }

/** Lazily loads one stored photo. */
export function usePhoto(id: string | undefined) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let live = true
    setUrl(undefined)
    if (id) loadPhoto(id).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [id])
  return url
}

function Thumb({ id, active, onClick, side }: { id: string; active: boolean; onClick: () => void; side: Side }) {
  const url = usePhoto(id)
  return (
    <motion.button
      layout
      className={`photo-thumb ${active ? 'active' : ''}`}
      onClick={onClick}
      whileTap={{ scale: 0.9 }}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.6 }}
      aria-label={`${SIDE_LABEL[side]} photo`}
    >
      {url ? <img src={url} alt="" /> : <span className="skeleton" style={{ position: 'absolute', inset: 0 }} />}
      <span className="photo-side">{SIDE_LABEL[side]}</span>
    </motion.button>
  )
}

/** Buttons + hidden inputs that add photos of the physical card. */
export function AddPhotoButtons({ card, side, onAdded, compact }: { card: CollectionCard; side: Side; onAdded?: (ids: string[]) => void; compact?: boolean }) {
  const addPhotos = useStore((s) => s.addPhotos)
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const native = Capacitor.isNativePlatform()

  const store = async (urls: string[]) => {
    if (!urls.length) return
    const ids = await addPhotos(card.id, urls, side)
    tap('medium')
    toast(urls.length > 1 ? `${urls.length} photos added` : 'Photo added')
    onAdded?.(ids)
  }
  const run = async (src: 'camera' | 'gallery') => {
    if (!native) return (src === 'camera' ? cam : gal).current?.click()
    setBusy(true)
    try {
      await store(await nativeCapture(src))
    } catch (e) {
      toast(`Couldn't get the photo: ${(e as Error).message}`, 'err')
    } finally {
      setBusy(false)
    }
  }
  const onFiles = async (f: FileList | null) => {
    if (!f?.length) return
    setBusy(true)
    try {
      await store(await filesToPhotos(f))
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button className={`btn ${compact ? 'sm' : ''}`} disabled={busy} onClick={() => run('camera')}>
        <Camera size={16} /> Take photo
      </button>
      <button className={`btn ${compact ? 'sm' : ''}`} disabled={busy} onClick={() => run('gallery')}>
        <ImagePlus size={16} /> From gallery
      </button>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
      <input ref={gal} type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
    </>
  )
}

/** The "My card" stage: the user's real photos, tiltable, swipeable, with thumbnails. */
export function PhysicalViewer({ card, width, index, setIndex }: { card: CollectionCard; width: number; index: number; setIndex: (i: number) => void }) {
  const photos = card.photos ?? []
  const { removePhoto, setPhotoSide } = useStore.getState()
  const [side, setSide] = useState<Side>('front')
  const [full, setFull] = useState(false)
  const cur = photos[Math.min(index, photos.length - 1)]
  const url = usePhoto(cur?.id)
  const h = Math.round((width * 88) / 63)

  // gentle tilt that follows the finger, like holding the card
  const tx = useMotionValue(0)
  const ty = useMotionValue(0)
  const rX = useSpring(useTransform(ty, [-1, 1], [10, -10]), { stiffness: 200, damping: 20 })
  const rY = useSpring(useTransform(tx, [-1, 1], [-14, 14]), { stiffness: 200, damping: 20 })
  const start = useRef<{ x: number; y: number } | null>(null)

  const go = (d: number) => {
    if (!photos.length) return
    tap()
    setIndex((index + d + photos.length) % photos.length)
  }

  if (!photos.length) {
    return (
      <div className="physical-empty" style={{ width, minHeight: h }}>
        <Camera size={36} />
        <b>No photos of your card yet</b>
        <span className="faint" style={{ fontSize: 13 }}>Snap the front and back of your copy to keep a record of its real condition.</span>
        <div className="row" style={{ gap: 8 }}>
          <button className={`chip`} aria-pressed={side === 'front'} onClick={() => setSide('front')}>{side === 'front' && <span className="chip-bg" />}<span>Front</span></button>
          <button className={`chip`} aria-pressed={side === 'back'} onClick={() => setSide('back')}>{side === 'back' && <span className="chip-bg" />}<span>Back</span></button>
        </div>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <AddPhotoButtons card={card} side={side} onAdded={() => setIndex(0)} />
        </div>
      </div>
    )
  }

  return (
    <div className="physical" style={{ width: '100%' }}>
      <div
        className="physical-stage"
        style={{ height: h + 24, perspective: 1200 }}
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          tx.set(((e.clientX - r.left) / r.width) * 2 - 1)
          ty.set(((e.clientY - r.top) / r.height) * 2 - 1)
        }}
        onPointerLeave={() => { tx.set(0); ty.set(0) }}
        onPointerUp={(e) => {
          const s = start.current
          start.current = null
          tx.set(0)
          ty.set(0)
          if (s && Math.abs(e.clientX - s.x) > 50 && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y)) go(e.clientX < s.x ? 1 : -1)
        }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={cur.id}
            className="physical-photo"
            style={{ width, height: h, rotateX: rX, rotateY: rY }}
            initial={{ opacity: 0, x: 60, rotateZ: 4, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, rotateZ: 0, scale: 1 }}
            exit={{ opacity: 0, x: -60, rotateZ: -4, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            onClick={() => url && setFull(true)}
          >
            {url ? <img src={url} alt={`${SIDE_LABEL[cur.side]} of your ${card.name}`} draggable={false} /> : <div className="skeleton" style={{ position: 'absolute', inset: 0 }} />}
            <span className="photo-side big">{SIDE_LABEL[cur.side]}</span>
          </motion.div>
        </AnimatePresence>
        {photos.length > 1 && (
          <>
            <button className="btn icon sm photo-nav left" aria-label="Previous photo" onClick={() => go(-1)}><ChevronLeft size={18} /></button>
            <button className="btn icon sm photo-nav right" aria-label="Next photo" onClick={() => go(1)}><ChevronRight size={18} /></button>
          </>
        )}
      </div>
      <div className="row wrap" style={{ justifyContent: 'center', gap: 6, marginTop: 6 }}>
        <select className="input" style={{ width: 'auto', minHeight: 36, padding: '4px 32px 4px 12px', fontSize: 13 }} value={cur.side} onChange={(e) => setPhotoSide(card.id, cur.id, e.target.value as Side)} aria-label="Which side is this photo">
          <option value="front">Front</option>
          <option value="back">Back</option>
          <option value="other">Detail</option>
        </select>
        <button className="btn sm icon" aria-label="Full screen" onClick={() => setFull(true)}><Maximize2 size={15} /></button>
        <button
          className="btn sm icon danger"
          aria-label="Delete photo"
          onClick={() => {
            if (!window.confirm('Delete this photo?')) return
            removePhoto(card.id, cur.id)
            setIndex(Math.max(0, index - 1))
            toast('Photo deleted', 'info')
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
      <Lightbox open={full} url={url} onClose={() => setFull(false)} />
    </div>
  )
}

/** Thumbnail strip shown under the stage in both 3D and photo modes. */
export function PhotoStrip({ card, active, onPick, onAdded }: { card: CollectionCard; active: number | null; onPick: (i: number) => void; onAdded: (ids: string[]) => void }) {
  const photos = card.photos ?? []
  return (
    <div className="photo-strip">
      <AnimatePresence initial={false}>
        {photos.map((p, i) => (
          <Thumb key={p.id} id={p.id} side={p.side} active={active === i} onClick={() => onPick(i)} />
        ))}
      </AnimatePresence>
      {photos.length > 0 && (
        <div className="row" style={{ gap: 6 }}>
          <AddPhotoButtons card={card} side={photos.some((p) => p.side === 'back') ? 'other' : 'back'} onAdded={onAdded} compact />
        </div>
      )}
    </div>
  )
}

function Lightbox({ open, url, onClose }: { open: boolean; url?: string; onClose: () => void }) {
  useBackHandler(open, onClose)
  const [zoom, setZoom] = useState(1)
  const pinch = useRef<{ d: number; z: number } | null>(null)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  useEffect(() => {
    if (open) setZoom(1)
  }, [open])
  const dist = () => {
    const [a, b] = Array.from(pts.current.values())
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  return createPortal(
    <AnimatePresence>
      {open && url && (
        <motion.div
          className="lightbox"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(e) => {
            pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            if (pts.current.size === 2) pinch.current = { d: dist(), z: zoom }
          }}
          onPointerMove={(e) => {
            if (!pts.current.has(e.pointerId)) return
            pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            if (pinch.current && pts.current.size === 2) setZoom(Math.min(5, Math.max(1, (pinch.current.z * dist()) / pinch.current.d)))
          }}
          onPointerUp={(e) => {
            pts.current.delete(e.pointerId)
            if (pts.current.size < 2) pinch.current = null
          }}
          onPointerCancel={(e) => pts.current.delete(e.pointerId)}
          onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2.5))}
        >
          <motion.div drag={zoom > 1} dragMomentum={false} style={{ touchAction: 'none' }} animate={{ scale: zoom }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}>
            <motion.img src={url} alt="" draggable={false} initial={{ scale: 0.85 }} animate={{ scale: 1 }} />
          </motion.div>
          <button className="btn icon lightbox-close" onClick={onClose} aria-label="Close photo"><X size={20} /></button>
          <span className="lightbox-hint faint">Pinch or double-tap to zoom</span>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
