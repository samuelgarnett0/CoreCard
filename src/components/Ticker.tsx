import { useEffect, useMemo, useRef } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { cardValue, priceChange, totalValue, unitValue, useStore } from '../store'
import { money, pct } from '../lib/util'
import { brandHex } from '../lib/brand'
import { valueChange } from '../lib/analytics'
import { AnimatedNumber } from './AnimatedNumber'

export function Ticker() {
  const cards = useStore((s) => s.cards)
  const speed = useStore((s) => s.settings.tickerSpeed)
  const reduced = useStore((s) => s.settings.motion === 'reduced')
  const openDetail = useStore((s) => s.openDetail)
  const setView = useStore((s) => s.setView)
  const history = useStore((s) => s.valueHistory)
  const total = useMemo(() => totalValue(cards), [cards])
  const change = useMemo(() => valueChange(history, total), [history, total])
  const brands = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of cards) m.set(c.brand, (m.get(c.brand) ?? 0) + cardValue(c))
    return Array.from(m.entries()).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  }, [cards])
  const trackRef = useRef<HTMLDivElement>(null)
  const paused = useRef(false)

  const items = useMemo(
    () =>
      cards
        .filter((c) => unitValue(c) != null)
        .sort((a, b) => (unitValue(b) ?? 0) - (unitValue(a) ?? 0))
        .slice(0, 40),
    [cards],
  )

  useEffect(() => {
    const el = trackRef.current
    if (!el || reduced || items.length === 0) {
      if (el) el.style.transform = ''
      return
    }
    let x = 0
    let prev = performance.now()
    let raf = 0
    const loop = (now: number) => {
      const dt = Math.min(64, now - prev)
      prev = now
      const half = el.scrollWidth / 2
      if (!paused.current && half > 0) {
        x -= (half / Math.max(8, speed)) * (dt / 1000)
        if (-x >= half) x += half
        el.style.transform = `translate3d(${x}px,0,0)`
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [items, brands, speed, reduced])

  const content = (dup: boolean) => [
    ...brands.map(([b, v]) => (
      <button key={(dup ? 'd' : '') + 'brand-' + b} className="tick tick-brand" onClick={() => setView('collection')} tabIndex={dup ? -1 : 0} aria-hidden={dup}>
        <span className="dot" style={{ background: brandHex(b) }} />
        <span className="muted">{b} total</span>
        <b>{money(v)}</b>
      </button>
    )),
    ...items.map((c) => {
      const ch = priceChange(c)
      return (
        <button key={(dup ? 'd' : '') + c.id} className="tick" onClick={() => openDetail(c.id)} tabIndex={dup ? -1 : 0} aria-hidden={dup}>
          {c.imageSmall && <img src={c.imageSmall} alt="" loading="lazy" />}
          <span className="muted">{c.name}</span>
          <b>{money(unitValue(c))}</b>
          {ch != null && Math.abs(ch) >= 0.05 ? (
            <span className={ch > 0 ? 'up' : 'down'} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 700 }}>
              {ch > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {pct(ch)}
            </span>
          ) : null}
        </button>
      )
    }),
  ]

  return (
    <div
      className="ticker glass"
      onPointerDown={() => (paused.current = true)}
      onPointerUp={() => (paused.current = false)}
      onPointerLeave={() => (paused.current = false)}
      onPointerCancel={() => (paused.current = false)}
    >
      <button className="ticker-total" onClick={() => setView('stats')} aria-label={`Collection value ${money(total)}. Open insights`}>
        <span className="live-dot" />
        <span className="ticker-total-label">TOTAL</span>
        <b><AnimatedNumber value={total} format={(n) => money(n)} /></b>
        {change && Math.abs(change.delta) >= 0.005 && (
          <span className={change.delta >= 0 ? 'up' : 'down'} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontWeight: 700, fontSize: 12 }}>
            {change.delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {change.pct != null ? pct(change.pct) : money(change.delta)}
            <span className="ticker-total-label">{change.label}</span>
          </span>
        )}
      </button>
      <div className={`ticker-viewport ${reduced ? 'manual' : ''}`}>
        {items.length === 0 && brands.length === 0 ? (
          <span className="muted ellipsis" style={{ paddingLeft: 12, fontSize: 13 }}>
            Add cards to your collection to track their market prices here
          </span>
        ) : (
          <div className="ticker-track" ref={trackRef}>
            {content(false)}
            {!reduced && content(true)}
          </div>
        )}
      </div>
    </div>
  )
}
