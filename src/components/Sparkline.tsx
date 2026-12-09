import { motion } from 'framer-motion'
import type { PricePoint } from '../types'
import { money } from '../lib/util'

export function Sparkline({ points, height = 120 }: { points: PricePoint[]; height?: number }) {
  if (points.length < 2) {
    return (
      <div className="faint" style={{ fontSize: 13, padding: '18px 0' }}>
        Price history builds up each time prices refresh.
      </div>
    )
  }
  const W = 400
  const H = height
  const pad = 8
  const vs = points.map((p) => p.v)
  const min = Math.min(...vs)
  const max = Math.max(...vs)
  const span = max - min || 1
  const t0 = points[0].t
  const t1 = points[points.length - 1].t
  const tspan = t1 - t0 || 1
  const xy = points.map((p) => [pad + ((p.t - t0) / tspan) * (W - pad * 2), pad + (1 - (p.v - min) / span) * (H - pad * 2)])
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${d} L${xy[xy.length - 1][0].toFixed(1)},${H} L${xy[0][0].toFixed(1)},${H} Z`
  const up = vs[vs.length - 1] >= vs[0]
  const color = up ? 'var(--up)' : 'var(--down)'
  return (
    <div>
      <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height }} role="img" aria-label="Price history">
        <defs>
          <linearGradient id="sparkfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={up ? '#4ade9b' : '#ff6b81'} stopOpacity="0.35" />
            <stop offset="1" stopColor={up ? '#4ade9b' : '#ff6b81'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.path d={area} fill="url(#sparkfill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} />
        <motion.path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
        />
      </svg>
      <div className="row faint" style={{ fontSize: 12, justifyContent: 'space-between' }}>
        <span>Low {money(min)}</span>
        <span>{points.length} data points</span>
        <span>High {money(max)}</span>
      </div>
    </div>
  )
}
