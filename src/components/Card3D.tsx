import { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useMotionTemplate, useTransform, type AnimationPlaybackControls } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { tap } from '../lib/util'

interface Props {
  front: string
  back?: string
  brand: string
  brandColor: string
  width: number
  foil?: boolean
  reduced?: boolean
  name: string
}

const RATIO = 88 / 63

/**
 * A real 3D card: front + back faces and four edge slabs (so it has thickness),
 * drag/swipe to spin with inertia, double-tap to flip, idle sway, light glare and foil sheen.
 */
export function Card3D({ front, back, brand, brandColor, width, foil, reduced, name }: Props) {
  const h = Math.round(width * RATIO)
  const thick = Math.max(3, Math.round(width * 0.014))
  const radius = width * 0.046

  const rx = useMotionValue(-8)
  const ry = useMotionValue(-18)
  const sway = useMotionValue(0)
  const totalY = useTransform(() => ry.get() + sway.get())

  // glare follows the light relative to the card's orientation
  const gx = useTransform(totalY, (v) => {
    const n = ((((v % 360) + 540) % 360) - 180) / 180 // -1..1
    return 50 - n * 120
  })
  const gy = useTransform(rx, (v) => 50 + v * 1.6)
  const glare = useMotionTemplate`radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,0.55), rgba(255,255,255,0.08) 35%, rgba(0,0,0,0.18) 75%)`
  const holoPos = useTransform(totalY, (v) => `${(v * 1.5) % 400}% ${50 + rx.get()}%`)

  const dragging = useRef(false)
  const last = useRef({ x: 0, y: 0, t: 0, vx: 0, vy: 0 })
  const anims = useRef<AnimationPlaybackControls[]>([])
  const lastTap = useRef(0)
  const [imgOk, setImgOk] = useState(true)

  useEffect(() => setImgOk(true), [front])

  // idle sway
  useEffect(() => {
    if (reduced) {
      sway.set(0)
      return
    }
    const ctl = animate(sway, [0, 14, 0, -14, 0], { duration: 9, repeat: Infinity, ease: 'easeInOut' })
    return () => ctl.stop()
  }, [reduced, sway])

  // entrance spin
  useEffect(() => {
    if (reduced) {
      ry.set(0)
      rx.set(0)
      return
    }
    ry.set(-200)
    const a = animate(ry, 0, { type: 'spring', stiffness: 60, damping: 14 })
    const b = animate(rx, -6, { type: 'spring', stiffness: 80, damping: 12 })
    anims.current.push(a, b)
    return () => {
      a.stop()
      b.stop()
    }
  }, [front, reduced, rx, ry])

  const stopAll = () => {
    anims.current.forEach((a) => a.stop())
    anims.current = []
  }

  const flip = () => {
    stopAll()
    tap('medium')
    const target = Math.round((ry.get() + 180) / 180) * 180
    anims.current.push(animate(ry, target, { type: 'spring', stiffness: 120, damping: 16 }))
  }

  const onDown = (e: React.PointerEvent) => {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    stopAll()
    dragging.current = true
    last.current = { x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0 }
  }
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current) return
    const now = performance.now()
    const dx = e.clientX - last.current.x
    const dy = e.clientY - last.current.y
    const dt = Math.max(1, now - last.current.t)
    ry.set(ry.get() + dx * 0.55)
    rx.set(Math.max(-55, Math.min(55, rx.get() - dy * 0.45)))
    last.current = {
      x: e.clientX,
      y: e.clientY,
      t: now,
      vx: 0.8 * ((dx * 0.55) / dt) * 1000 + 0.2 * last.current.vx,
      vy: 0.8 * ((-dy * 0.45) / dt) * 1000 + 0.2 * last.current.vy,
    }
  }
  const onUp = () => {
    if (!dragging.current) return
    dragging.current = false
    const moved = Math.abs(last.current.vx) > 30
    if (moved) {
      // spin with momentum, then settle on the nearest face
      anims.current.push(
        animate(ry, ry.get(), {
          type: 'inertia',
          velocity: last.current.vx,
          power: 0.6,
          timeConstant: 420,
          modifyTarget: (v) => Math.round(v / 180) * 180,
          bounceStiffness: 140,
          bounceDamping: 18,
        }),
      )
    } else {
      const now = performance.now()
      if (now - lastTap.current < 320) flip()
      lastTap.current = now
      anims.current.push(animate(ry, Math.round(ry.get() / 180) * 180, { type: 'spring', stiffness: 90, damping: 14 }))
    }
    anims.current.push(animate(rx, -6, { type: 'spring', stiffness: 90, damping: 12 }))
  }

  const half = thick / 2
  const edge = (style: React.CSSProperties) => <div className="edge" style={style} />

  return (
    <div
      className="stage3d"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role="img"
      aria-label={`${name} — drag to rotate, double-tap to flip`}
      style={{ height: h + 60 }}
    >
      <div className="shadow3d" style={{ width: width * 0.8 }} />
      <motion.div
        className="card3d"
        style={{ width, height: h, rotateX: rx, rotateY: totalY, ['--half' as string]: `${half}px` }}
      >
        {/* edges (inset by corner radius so the rounded corners stay clean) */}
        {edge({ width: thick, height: h - radius * 2, left: width / 2 - half, top: radius, transform: `rotateY(90deg) translateZ(${width / 2}px)` })}
        {edge({ width: thick, height: h - radius * 2, left: width / 2 - half, top: radius, transform: `rotateY(-90deg) translateZ(${width / 2}px)` })}
        {edge({ width: width - radius * 2, height: thick, left: radius, top: h / 2 - half, transform: `rotateX(90deg) translateZ(${h / 2}px)` })}
        {edge({ width: width - radius * 2, height: thick, left: radius, top: h / 2 - half, transform: `rotateX(-90deg) translateZ(${h / 2}px)` })}

        <div className="face front" style={{ background: '#111' }}>
          {imgOk && front ? (
            <img src={front} alt="" draggable={false} onError={() => setImgOk(false)} />
          ) : (
            <div className="placeholder-art">{name}</div>
          )}
          {foil && (
            <motion.div
              className="holo"
              style={{
                backgroundImage:
                  'linear-gradient(115deg, #ff008455 0%, #fca40055 20%, #ffff0055 35%, #00ff8a55 50%, #00cfff55 65%, #cc4cfa55 80%, #ff008455 100%)',
                backgroundSize: '400% 400%',
                backgroundPosition: holoPos,
              }}
            />
          )}
          <motion.div className="glare" style={{ background: glare }} />
        </div>
        <div className="face back">
          {back ? (
            <img src={back} alt="" draggable={false} />
          ) : (
            <CardBack brand={brand} color={brandColor} />
          )}
          <motion.div className="glare" style={{ background: glare }} />
        </div>
      </motion.div>
    </div>
  )
}

export function CardBack({ brand, color }: { brand: string; color: string }) {
  return (
    <div
      className="card-back-art"
      style={{
        background: `radial-gradient(circle at 50% 45%, ${color}cc, ${color}33 45%, #0b0d1f 80%), repeating-linear-gradient(45deg, rgba(255,255,255,.06) 0 6px, transparent 6px 14px), #0b0d1f`,
      }}
    >
      <div style={{ position: 'absolute', inset: '5%', borderRadius: 10, border: `2px solid ${color}aa` }} />
      <div style={{ textAlign: 'center', position: 'relative' }}>
        <Sparkles size={34} color="#fff" />
        <div style={{ fontWeight: 900, letterSpacing: '0.12em', fontSize: 15, marginTop: 6 }}>CORECARD</div>
        <div style={{ fontSize: 11, opacity: 0.8, marginTop: 4 }}>{brand}</div>
      </div>
    </div>
  )
}
