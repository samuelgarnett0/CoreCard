import { useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Table2, BarChart3 } from 'lucide-react'
import { useSize } from '../lib/useSize'

/* Shared chart pieces. Marks follow the dataviz method: thin marks, 4px rounded data-ends
 * anchored to the baseline, 2px lines, recessive grid, text in text inks (never series
 * colour), a hover/tap tooltip on every chart and a table view for every chart. */

export const SERIES_BLUE = '#338ced' // sequential/single-series hue, validated on the dark surface
const GRID = 'rgba(255,255,255,0.08)'

export function ChartCard({
  title,
  subtitle,
  caveat,
  table,
  children,
  action,
}: {
  title: string
  subtitle?: ReactNode
  caveat?: string
  table?: { head: string[]; rows: (string | number)[][] }
  children: ReactNode
  action?: ReactNode
}) {
  const [asTable, setAsTable] = useState(false)
  return (
    <motion.section className="glass panel chart-card" initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ type: 'spring', stiffness: 220, damping: 26 }}>
      <div className="chart-head">
        <div className="grow" style={{ minWidth: 0 }}>
          <h3>{title}</h3>
          {subtitle && <div className="faint chart-sub">{subtitle}</div>}
        </div>
        {action}
        {table && (
          <button className="btn sm icon ghost" aria-pressed={asTable} aria-label={asTable ? 'Show chart' : 'Show as table'} onClick={() => setAsTable((t) => !t)}>
            {asTable ? <BarChart3 size={16} /> : <Table2 size={16} />}
          </button>
        )}
      </div>
      {asTable && table ? (
        <div className="chart-table-wrap">
          <table className="chart-table">
            <thead><tr>{table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        children
      )}
      {caveat && <div className="faint chart-caveat">{caveat}</div>}
    </motion.section>
  )
}

function Tooltip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  // keep inside the chart horizontally, sit above the pointer
  const left = Math.max(4, Math.min(w - 164, x - 80))
  return (
    <div className="chart-tip" style={{ left, top: Math.max(0, y - 58) }}>
      {children}
    </div>
  )
}

/* ------------------------------------------------------------------ line chart (one series) */
export function LineChart({ points, format, height = 200, dateFmt }: { points: { t: number; v: number }[]; format: (n: number) => string; height?: number; dateFmt: (t: number) => string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { width } = useSize(ref)
  const [hover, setHover] = useState<number | null>(null)
  const padL = 56, padR = 10, padT = 12, padB = 24
  const W = Math.max(0, width)
  const geo = useMemo(() => {
    if (points.length < 2 || W === 0) return null
    const vs = points.map((p) => p.v)
    let min = Math.min(...vs), max = Math.max(...vs)
    if (min === max) { min -= Math.max(1, min * 0.05); max += Math.max(1, max * 0.05) }
    const pad = (max - min) * 0.12
    min = Math.max(0, min - pad); max += pad
    const t0 = points[0].t, t1 = points[points.length - 1].t
    const x = (t: number) => padL + ((t - t0) / (t1 - t0 || 1)) * (W - padL - padR)
    const y = (v: number) => padT + (1 - (v - min) / (max - min)) * (height - padT - padB)
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
    const ticks = [min, (min + max) / 2, max]
    return { x, y, d, ticks, t0, t1 }
  }, [points, W, height])

  const onMove = (clientX: number) => {
    if (!geo || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const px = clientX - r.left
    let best = 0, bd = Infinity
    points.forEach((p, i) => { const d = Math.abs(geo.x(p.t) - px); if (d < bd) { bd = d; best = i } })
    setHover(best)
  }

  return (
    <div ref={ref} className="chart-box" style={{ height }} onPointerMove={(e) => onMove(e.clientX)} onPointerDown={(e) => onMove(e.clientX)} onPointerLeave={() => setHover(null)}>
      {geo && (
        <svg width={W} height={height} role="img" aria-label="Line chart">
          {geo.ticks.map((v, i) => (
            <g key={i}>
              <line x1={padL} x2={W - padR} y1={geo.y(v)} y2={geo.y(v)} stroke={GRID} />
              <text x={padL - 8} y={geo.y(v) + 4} textAnchor="end" className="axis-text">{format(v)}</text>
            </g>
          ))}
          <text x={padL} y={height - 6} className="axis-text">{dateFmt(geo.t0)}</text>
          <text x={W - padR} y={height - 6} textAnchor="end" className="axis-text">{dateFmt(geo.t1)}</text>
          <motion.path d={geo.d} fill="none" stroke={SERIES_BLUE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
          {hover != null && (
            <g>
              <line x1={geo.x(points[hover].t)} x2={geo.x(points[hover].t)} y1={padT} y2={height - padB} stroke="rgba(255,255,255,.35)" strokeDasharray="3 3" />
              <circle cx={geo.x(points[hover].t)} cy={geo.y(points[hover].v)} r={5} fill={SERIES_BLUE} stroke="#161a33" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {geo && hover != null && (
        <Tooltip x={geo.x(points[hover].t)} y={geo.y(points[hover].v)} w={W}>
          <b>{format(points[hover].v)}</b>
          <span>{dateFmt(points[hover].t)}</span>
        </Tooltip>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ horizontal bars */
export interface BarRow { label: string; value: number; display: string; color?: string; sub?: string }

export function HBars({ rows, max }: { rows: BarRow[]; max?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const m = max ?? Math.max(...rows.map((r) => r.value), 0)
  return (
    <div className="hbars" onPointerLeave={() => setHover(null)}>
      {rows.map((r, i) => (
        <div key={r.label} className={`hbar-row ${hover === i ? 'hover' : ''}`} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
          <div className="hbar-label">
            {r.color && <span className="dot" style={{ background: r.color }} />}
            <span className="ellipsis">{r.label}</span>
            <b>{r.display}</b>
          </div>
          <div className="hbar-track">
            <motion.div
              className="hbar-fill"
              style={{ background: r.color ?? SERIES_BLUE }}
              initial={{ width: 0 }}
              whileInView={{ width: `${m > 0 ? Math.max(1.5, (r.value / m) * 100) : 0}%` }}
              viewport={{ once: true }}
              transition={{ type: 'spring', stiffness: 90, damping: 20, delay: i * 0.04 }}
            />
          </div>
          {hover === i && r.sub && <div className="hbar-sub faint">{r.sub}</div>}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ columns (one series) */
export function Columns({ data, height = 160, format }: { data: { label: string; value: number; tip: string }[]; height?: number; format: (n: number) => string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { width } = useSize(ref)
  const [hover, setHover] = useState<number | null>(null)
  const padB = 22, padT = 18
  const max = Math.max(...data.map((d) => d.value), 0)
  const n = data.length
  const slot = n ? width / n : 0
  const bw = Math.max(4, Math.min(34, slot - 6)) // 2px+ surface gap between adjacent bars
  const y = (v: number) => (max > 0 ? (v / max) * (height - padB - padT) : 0)
  // label only the tallest bar and the hovered one (selective direct labels)
  const peak = data.findIndex((d) => d.value === max)
  return (
    <div ref={ref} className="chart-box" style={{ height }} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Column chart">
          <line x1={0} x2={width} y1={height - padB} y2={height - padB} stroke={GRID} />
          {data.map((d, i) => {
            const h = y(d.value)
            const x = i * slot + (slot - bw) / 2
            const r = Math.min(4, bw / 2, h)
            const top = height - padB - h
            // rounded data-end, square at the baseline
            const path = h <= 0 ? '' : `M${x},${height - padB} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${height - padB} Z`
            const showLabel = (i === peak && d.value > 0) || i === hover
            return (
              <g key={d.label} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                <rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
                {path && (
                  <motion.path d={path} fill={SERIES_BLUE} opacity={hover == null || hover === i ? 1 : 0.55} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} style={{ transformOrigin: `0px ${height - padB}px` }} transition={{ type: 'spring', stiffness: 120, damping: 18, delay: i * 0.03 }} />
                )}
                {showLabel && <text x={x + bw / 2} y={top - 5} textAnchor="middle" className="axis-text strong">{format(d.value)}</text>}
                {(n <= 8 || i % Math.ceil(n / 6) === 0 || i === n - 1) && (
                  <text x={x + bw / 2} y={height - 6} textAnchor="middle" className="axis-text">{d.label}</text>
                )}
              </g>
            )
          })}
        </svg>
      )}
      {hover != null && width > 0 && (
        <Tooltip x={hover * slot + slot / 2} y={height - padB - y(data[hover].value)} w={width}>
          <b>{data[hover].tip}</b>
          <span>{data[hover].label}</span>
        </Tooltip>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ composition bar (100%) */
export function SegmentBar({ segments, format }: { segments: { label: string; value: number; color: string }[]; format: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null)
  const total = segments.reduce((s, x) => s + x.value, 0)
  if (total <= 0) return null
  return (
    <div>
      <div className="segbar" onPointerLeave={() => setHover(null)}>
        {segments.map((s, i) => (
          <motion.div
            key={s.label}
            className="segbar-seg"
            style={{ background: s.color, opacity: hover == null || hover === i ? 1 : 0.5 }}
            initial={{ flexGrow: 0 }}
            whileInView={{ flexGrow: s.value / total }}
            viewport={{ once: true }}
            transition={{ type: 'spring', stiffness: 80, damping: 18, delay: i * 0.05 }}
            onPointerEnter={() => setHover(i)}
            onPointerDown={() => setHover(i)}
            aria-label={`${s.label}: ${format(s.value)}`}
          />
        ))}
      </div>
      {/* legend: identity never rests on colour alone */}
      <div className="seg-legend">
        {segments.map((s, i) => (
          <div key={s.label} className={`seg-legend-row ${hover === i ? 'hover' : ''}`} onPointerEnter={() => setHover(i)}>
            <span className="dot" style={{ background: s.color }} />
            <span className="ellipsis grow">{s.label}</span>
            <b>{format(s.value)}</b>
            <span className="faint" style={{ width: 44, textAlign: 'right' }}>{((s.value / total) * 100).toFixed(s.value / total < 0.01 ? 1 : 0)}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}
