import { useEffect, useMemo, useRef } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { BookOpen, Plus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import { cardValue, priceChange, purchaseUSD, unitValue, useStore } from '../store'
import { CardTile } from '../components/CardTile'
import { brandHex } from '../lib/brand'
import { money, pct, tap, timeAgo } from '../lib/util'

function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  const first = useRef(true)
  useEffect(() => {
    const c = animate(mv, value, { duration: first.current ? 1.2 : 0.6, ease: [0.16, 1, 0.3, 1] })
    first.current = false
    return () => c.stop()
  }, [value, mv])
  return <motion.span>{text}</motion.span>
}

export function HomeView() {
  const cards = useStore((s) => s.cards)
  const binders = useStore((s) => s.binders)
  const refreshing = useStore((s) => s.refreshing)
  const lastRefresh = useStore((s) => s.lastRefresh)
  const { refreshPrices, setView, openDetail } = useStore.getState()

  const stats = useMemo(() => {
    let total = 0
    let count = 0
    let delta = 0
    let paid = 0
    let hasPaid = false
    for (const c of cards) {
      total += cardValue(c)
      count += c.quantity
      const h = c.history
      if (c.manualPrice == null && h.length >= 2) delta += (h[h.length - 1].v - h[h.length - 2].v) * c.quantity
      if (c.purchasePrice != null) {
        paid += purchaseUSD(c)! * c.quantity
        hasPaid = true
      }
    }
    const byBrand = new Map<string, number>()
    for (const c of cards) byBrand.set(c.brand, (byBrand.get(c.brand) ?? 0) + cardValue(c))
    const brands = Array.from(byBrand.entries()).sort((a, b) => b[1] - a[1])
    const movers = cards
      .map((c) => ({ c, ch: priceChange(c) }))
      .filter((x) => x.ch != null && Math.abs(x.ch) >= 0.05)
      .sort((a, b) => Math.abs(b.ch!) - Math.abs(a.ch!))
      .slice(0, 6)
    const top = [...cards].sort((a, b) => (unitValue(b) ?? 0) - (unitValue(a) ?? 0)).slice(0, 12)
    const recent = [...cards].sort((a, b) => b.addedAt - a.addedAt).slice(0, 12)
    return { total, count, delta, paid, hasPaid, brands, movers, top, recent, unique: cards.length }
  }, [cards])

  if (!cards.length) {
    return (
      <motion.div className="glass panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ textAlign: 'center', padding: 'clamp(28px, 7vw, 56px) 20px' }}>
        <motion.div
          style={{ display: 'inline-block', fontSize: 64 }}
          animate={{ rotateY: [0, 360] }}
          transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut', repeatDelay: 1 }}
        >
          🃏
        </motion.div>
        <h2 style={{ margin: '10px 0 6px', letterSpacing: '-0.03em', fontSize: 'clamp(22px, 5vw, 32px)' }}>Welcome to CoreCard</h2>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto' }}>
          Log Pokémon, Magic, Yu-Gi-Oh!, Lorcana, sports and any other trading cards. Track live market prices, spin cards in 3D and build virtual binders.
        </p>
        <div className="row wrap" style={{ justifyContent: 'center', marginTop: 20 }}>
          <button className="btn primary" onClick={() => setView('search')}><Plus size={18} /> Add cards</button>
          <button className="btn" onClick={() => setView('binder')}><BookOpen size={18} /> Binders</button>
        </div>
      </motion.div>
    )
  }

  const deltaPct = stats.total - stats.delta > 0 ? (stats.delta / (stats.total - stats.delta)) * 100 : 0
  const gain = stats.total - stats.paid

  return (
    <div>
      <div className="stats">
        <motion.div className="glass stat" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="label">Collection value</div>
          <div className="value"><CountUp value={stats.total} format={(n) => money(n)} /></div>
          <div style={{ fontSize: 13, marginTop: 4 }} className={stats.delta >= 0 ? 'up' : 'down'}>
            {stats.delta !== 0 ? (
              <span className="row" style={{ gap: 4 }}>
                {stats.delta > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {money(Math.abs(stats.delta))} ({pct(deltaPct)}) last update
              </span>
            ) : (
              <span className="faint">No change since last update</span>
            )}
          </div>
        </motion.div>
        <motion.div className="glass stat" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <div className="label">Cards</div>
          <div className="value"><CountUp value={stats.count} format={(n) => Math.round(n).toLocaleString()} /></div>
          <div className="faint" style={{ fontSize: 13, marginTop: 4 }}>{stats.unique} unique · {binders.length} binders</div>
        </motion.div>
        <motion.div className="glass stat" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <div className="label">{stats.hasPaid ? 'Profit / loss' : 'Prices'}</div>
          {stats.hasPaid ? (
            <div className={`value ${gain >= 0 ? 'up' : 'down'}`}><CountUp value={gain} format={(n) => money(n)} /></div>
          ) : (
            <div className="value" style={{ fontSize: 18 }}>{lastRefresh ? timeAgo(lastRefresh) : 'Not refreshed yet'}</div>
          )}
          <button className="btn sm" style={{ marginTop: 8 }} disabled={refreshing} onClick={() => { tap(); refreshPrices() }}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> {refreshing ? 'Refreshing…' : 'Refresh prices'}
          </button>
        </motion.div>
      </div>

      <div className="home-grid section">
        <motion.div className="glass panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
          <div className="section-head"><h2>By brand</h2></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {stats.brands.map(([b, v], i) => {
              const share = stats.total > 0 ? v / stats.total : 0
              return (
                <div key={b}>
                  <div className="row" style={{ fontSize: 14, marginBottom: 6 }}>
                    <span className="dot" style={{ background: brandHex(b) }} />
                    <span className="grow ellipsis">{b}</span>
                    <b>{money(v)}</b>
                    <span className="faint" style={{ width: 44, textAlign: 'right', fontSize: 12 }}>{Math.round(share * 100)}%</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 8, background: 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
                    <motion.div
                      style={{ height: '100%', borderRadius: 8, background: `linear-gradient(90deg, ${brandHex(b)}, ${brandHex(b)}88)`, boxShadow: `0 0 12px ${brandHex(b)}88` }}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(2, share * 100)}%` }}
                      transition={{ type: 'spring', stiffness: 80, damping: 18, delay: 0.2 + i * 0.06 }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </motion.div>

        <motion.div className="glass panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
          <div className="section-head"><h2>Movers</h2></div>
          {stats.movers.length === 0 ? (
            <div className="faint" style={{ fontSize: 14 }}>Price changes appear here after prices refresh over time.</div>
          ) : (
            <div className="list">
              {stats.movers.map(({ c, ch }) => (
                <button key={c.id} className="list-row glass-lite" style={{ textAlign: 'left', width: '100%' }} onClick={() => openDetail(c.id)}>
                  {c.imageSmall && <img src={c.imageSmall} alt="" loading="lazy" />}
                  <span className="grow" style={{ minWidth: 0 }}>
                    <div className="ellipsis" style={{ fontWeight: 700, fontSize: 14 }}>{c.name}</div>
                    <div className="faint ellipsis" style={{ fontSize: 12 }}>{c.setName}</div>
                  </span>
                  <span style={{ textAlign: 'right' }}>
                    <b>{money(unitValue(c))}</b>
                    <div className={ch! > 0 ? 'up' : 'down'} style={{ fontSize: 12, fontWeight: 700 }}>{pct(ch!)}</div>
                  </span>
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      <section className="section">
        <div className="section-head"><h2>Most valuable</h2><button className="btn sm ghost" onClick={() => setView('collection')}>See all</button></div>
        <div className="card-grid">
          {stats.top.map((c, i) => <CardTile key={c.id} card={c} onOpen={openDetail} index={i} />)}
        </div>
      </section>
      <section className="section">
        <div className="section-head"><h2>Recently added</h2></div>
        <div className="card-grid">
          {stats.recent.map((c, i) => <CardTile key={c.id} card={c} onOpen={openDetail} index={i} />)}
        </div>
      </section>
    </div>
  )
}
