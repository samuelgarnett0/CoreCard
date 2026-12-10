import { useMemo, useState } from 'react'
import { motion, LayoutGroup } from 'framer-motion'
import { BarChart3, Plus, TrendingDown, TrendingUp } from 'lucide-react'
import { cardValue, purchaseUSD, unitValue, useStore } from '../store'
import type { CollectionCard, PricePoint } from '../types'
import { brandHex } from '../lib/brand'
import { finishFor, FINISHES } from '../lib/finish'
import { sinceAdded, valueChange } from '../lib/analytics'
import { money, moneyCompact, pct, tap, timeAgo } from '../lib/util'
import { displayCurrency, toDisplay } from '../lib/fx'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { ChartCard, Columns, HBars, LineChart, SegmentBar, type BarRow } from '../components/charts'

const RANGES = [
  { id: '7d', label: '7D', ms: 7 * 86_400_000 },
  { id: '30d', label: '30D', ms: 30 * 86_400_000 },
  { id: '90d', label: '90D', ms: 90 * 86_400_000 },
  { id: 'all', label: 'All', ms: Infinity },
] as const
type RangeId = (typeof RANGES)[number]['id']

/** price bins in the display currency, scaled for currencies like JPY or KRW */
function priceBuckets() {
  const f = Math.pow(10, Math.max(0, Math.round(Math.log10(toDisplay(1)))))
  const edges = [1, 5, 10, 25, 50, 100, 250].map((e) => e * f)
  const short = new Intl.NumberFormat(undefined, { style: 'currency', currency: displayCurrency(), notation: 'compact', maximumSignificantDigits: 2 })
  const fmt = (n: number) => short.format(n)
  return [
    { label: `<${fmt(edges[0])}`, range: `Under ${fmt(edges[0])}`, max: edges[0] },
    ...edges.slice(0, -1).map((e, i) => ({ label: fmt(e), range: `${fmt(e)}–${fmt(edges[i + 1])}`, max: edges[i + 1] })),
    { label: `${fmt(edges[6])}+`, range: `${fmt(edges[6])} and up`, max: Infinity },
  ]
}

const dateShort = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function sumBy<K>(cards: CollectionCard[], key: (c: CollectionCard) => K, val: (c: CollectionCard) => number) {
  const m = new Map<K, number>()
  for (const c of cards) m.set(key(c), (m.get(key(c)) ?? 0) + val(c))
  return Array.from(m.entries()).sort((a, b) => b[1] - a[1])
}

/** Fold everything past `keep` rows into one "Other" row so no generated hue is ever needed. */
function foldOther(rows: [string, number][], keep: number): [string, number][] {
  if (rows.length <= keep) return rows
  const rest = rows.slice(keep - 1).reduce((s, r) => s + r[1], 0)
  return [...rows.slice(0, keep - 1), [`Other (${rows.length - keep + 1})`, rest]]
}

function Kpi({ label, children, sub, delay = 0 }: { label: string; children: React.ReactNode; sub?: React.ReactNode; delay?: number }) {
  return (
    <motion.div className="glass stat" initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay }}>
      <div className="label">{label}</div>
      <div className="value">{children}</div>
      {sub && <div className="faint stat-sub">{sub}</div>}
    </motion.div>
  )
}

function Delta({ v, p }: { v: number; p?: number | null }) {
  if (!v) return <span className="faint">No change</span>
  return (
    <span className={`row ${v > 0 ? 'up' : 'down'}`} style={{ gap: 4, display: 'inline-flex' }}>
      {v > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      {money(Math.abs(v))}{p != null && ` (${pct(p)})`}
    </span>
  )
}

export function StatsView() {
  const cards = useStore((s) => s.cards)
  const decks = useStore((s) => s.decks)
  const history = useStore((s) => s.valueHistory)
  const lastRefresh = useStore((s) => s.lastRefresh)
  const { setView, openDetail } = useStore.getState()
  const [range, setRange] = useState<RangeId>('30d')
  const fxKey = useStore((s) => s.fx.updatedAt) + displayCurrency()

  const a = useMemo(() => {
    const total = cards.reduce((s, c) => s + cardValue(c), 0)
    const qty = cards.reduce((s, c) => s + c.quantity, 0)
    const priced = cards.filter((c) => unitValue(c) != null)
    // per-copy values (each copy counts once)
    const copyValues: number[] = []
    for (const c of priced) for (let i = 0; i < c.quantity; i++) copyValues.push(unitValue(c)!)
    const withCost = cards.filter((c) => c.purchasePrice != null)
    const cost = withCost.reduce((s, c) => s + purchaseUSD(c)! * c.quantity, 0)
    const costValue = withCost.reduce((s, c) => s + cardValue(c), 0)
    const sets = new Set(cards.map((c) => `${c.brand}|${c.setName}`)).size
    const brands = sumBy(cards, (c) => c.brand, cardValue)
    const byVal = [...cards].sort((x, y) => cardValue(y) - cardValue(x))
    const top10 = byVal.slice(0, 10).reduce((s, c) => s + cardValue(c), 0)
    const graded = cards.filter((c) => c.grade?.trim()).reduce((s, c) => s + c.quantity, 0)

    const rarity = foldOther(sumBy(cards, (c) => c.rarity?.trim() || 'Unknown', cardValue), 8)
    const setsRows = sumBy(cards, (c) => `${c.setName}${c.brand ? ` · ${c.brand}` : ''}`, cardValue).slice(0, 8)
    const condition = sumBy(cards, (c) => c.condition, (c) => c.quantity)
    const finishes = sumBy(cards, (c) => c.finish ?? finishFor(c.source, c.variant, c.variantLabel, c.rarity), (c) => c.quantity)
    const foils = finishes.filter(([f]) => f !== 'normal').reduce((s, r) => s + r[1], 0)

    const BUCKETS = priceBuckets()
    const hist = BUCKETS.map((b) => ({ label: b.label, value: 0, tip: '', range: '' }))
    for (const usd of copyValues) {
      const v = toDisplay(usd)
      const i = BUCKETS.findIndex((b) => v < b.max)
      hist[i].value++
    }
    hist.forEach((h, i) => { h.tip = `${h.value} ${h.value === 1 ? 'copy' : 'copies'} · ${BUCKETS[i].range}`; h.range = BUCKETS[i].range })

    // cards added per month, last 12 months (zero-filled so gaps are honest)
    const now = new Date()
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
      return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString(undefined, { month: 'short' }), full: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), value: 0 }
    })
    for (const c of cards) {
      const d = new Date(c.addedAt)
      const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`)
      if (m) m.value += c.quantity
    }

    const deckRows = decks
      .map((d) => {
        const inDeck = cards.filter((c) => c.deckIds.includes(d.id))
        return { name: d.name, value: inDeck.reduce((s, c) => s + cardValue(c), 0), n: inDeck.reduce((s, c) => s + c.quantity, 0) }
      })
      .sort((x, y) => y.value - x.value)

    const movers = cards
      .map((c) => ({ c, ch: sinceAdded(c), d: c.history.length >= 2 ? (c.history[c.history.length - 1].v - c.history[0].v) * c.quantity : 0 }))
      .filter((x) => x.ch != null && x.c.manualPrice == null && Math.abs(x.ch) >= 0.1)
    const gainers = movers.filter((x) => x.d > 0).sort((x, y) => y.d - x.d).slice(0, 5)
    const losers = movers.filter((x) => x.d < 0).sort((x, y) => x.d - y.d).slice(0, 5)

    const pl = withCost
      .map((c) => ({ c, d: cardValue(c) - purchaseUSD(c)! * c.quantity }))
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
      .slice(0, 8)

    const DAY = 86_400_000
    const fresh = { day: 0, week: 0, old: 0, none: 0, manual: 0 }
    for (const c of cards) {
      if (c.manualPrice != null) fresh.manual++
      else if (!c.price || c.price.market == null) fresh.none++
      else if (Date.now() - c.price.updatedAt < DAY) fresh.day++
      else if (Date.now() - c.price.updatedAt < 7 * DAY) fresh.week++
      else fresh.old++
    }

    return {
      total, qty, unique: cards.length, sets, brands, top10, graded, foils,
      avg: copyValues.length ? copyValues.reduce((s, v) => s + v, 0) / copyValues.length : 0,
      med: median(copyValues), max: byVal[0],
      cost, costValue, hasCost: withCost.length > 0,
      rarity, setsRows, condition, finishes, hist, months, deckRows, gainers, losers, pl, fresh,
    }
  }, [cards, decks, fxKey])

  const series = useMemo(() => {
    const ms = RANGES.find((r) => r.id === range)!.ms
    const cutoff = Date.now() - ms
    const pts: PricePoint[] = history.filter((p) => p.t >= cutoff)
    // carry the last value from before the window in, so the line starts at the window edge
    const before = [...history].reverse().find((p) => p.t < cutoff)
    if (before && Number.isFinite(ms)) pts.unshift({ t: cutoff, v: before.v })
    if (pts.length && pts[pts.length - 1].t < Date.now() - 60_000) pts.push({ t: Date.now(), v: a.total })
    return pts
  }, [history, range, a.total])

  const change = valueChange(history, a.total, RANGES.find((r) => r.id === range)!.ms === Infinity ? Date.now() : RANGES.find((r) => r.id === range)!.ms)

  const day = valueChange(history, a.total)

  if (!cards.length) {
    return (
      <motion.div className="glass panel empty" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <BarChart3 size={44} style={{ opacity: 0.6 }} />
        <h2 style={{ margin: '10px 0 6px' }}>No stats yet</h2>
        <p className="muted" style={{ maxWidth: 420, margin: '0 auto 18px' }}>Add a few cards and CoreCard will chart your collection's value, brands, rarities, conditions and more.</p>
        <button className="btn primary" onClick={() => setView('search')}><Plus size={18} /> Add cards</button>
      </motion.div>
    )
  }

  const pl = a.costValue - a.cost
  const brandSegs = foldOther(a.brands, 8).map(([b, v]) => ({ label: b, value: v, color: b.startsWith('Other (') ? '#8b90a8' : brandHex(b) }))
  const finishLabel = (f: string) => FINISHES.find((x) => x.id === f)?.label ?? f
  const freshTotal = cards.length

  return (
    <div className="stats-view">
      <div className="stats">
        <Kpi label="Collection value" sub={day ? <><Delta v={day.delta} p={day.pct} /> {day.label}</> : 'Tracking starts now'}>
          <AnimatedNumber value={a.total} format={(n) => money(n)} />
        </Kpi>
        <Kpi label={a.hasCost ? 'Profit / loss' : 'Cost basis'} delay={0.04} sub={a.hasCost ? `on ${money(a.cost)} paid` : 'Add purchase prices to see P/L'}>
          {a.hasCost ? <span className={pl >= 0 ? 'up' : 'down'}><AnimatedNumber value={pl} format={(n) => money(n)} /></span> : '—'}
        </Kpi>
        <Kpi label="Average card" delay={0.08} sub={<>Median {money(a.med)}{a.max ? <> · top <b className="muted">{a.max.name}</b></> : null}</>}>
          <AnimatedNumber value={a.avg} format={(n) => money(n)} />
        </Kpi>
        <Kpi label="Cards" delay={0.12} sub={`${a.unique} unique · ${a.sets} sets · ${a.brands.length} brands`}>
          <AnimatedNumber value={a.qty} format={(n) => Math.round(n).toLocaleString()} />
        </Kpi>
        <Kpi label="Top 10 share" delay={0.16} sub="of value in your 10 priciest cards">
          {a.total > 0 ? `${Math.round((a.top10 / a.total) * 100)}%` : '—'}
        </Kpi>
        <Kpi label="Foils · graded" delay={0.2} sub={`${a.qty ? Math.round((a.foils / a.qty) * 100) : 0}% foil or special finish`}>
          {a.foils} <span className="faint" style={{ fontSize: '0.6em' }}>·</span> {a.graded}
        </Kpi>
      </div>

      <div className="stats-grid section">
        <ChartCard
          title="Collection value over time"
          subtitle={change ? <>Change {RANGES.find((r) => r.id === range)!.label}: <Delta v={change.delta} p={change.pct} /></> : 'Recorded each time your prices or cards change'}
          caveat={series.length < 2 ? undefined : 'Recorded on this device whenever prices refresh or cards change.'}
          table={{ head: ['Date', 'Value'], rows: series.slice(-60).reverse().map((p) => [new Date(p.t).toLocaleString(), money(p.v)]) }}
          action={
            <LayoutGroup id="range">
              <div className="range-chips" role="group" aria-label="Time range">
                {RANGES.map((r) => (
                  <button key={r.id} className="chip sm" aria-pressed={range === r.id} onClick={() => { tap(); setRange(r.id) }}>
                    {range === r.id && <motion.span layoutId="range-pill" className="chip-bg" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
            </LayoutGroup>
          }
        >
          {series.length >= 2 ? (
            <LineChart points={series} format={moneyCompact} dateFmt={dateShort} height={210} />
          ) : (
            <div className="chart-empty faint">Not enough history in this range yet. Refresh prices over a few days to build the chart.</div>
          )}
        </ChartCard>

        <ChartCard title="Value by brand" subtitle={`${a.brands.length} brand${a.brands.length === 1 ? '' : 's'}`} table={{ head: ['Brand', 'Value', 'Share'], rows: a.brands.map(([b, v]) => [b, money(v), a.total ? `${((v / a.total) * 100).toFixed(1)}%` : '—']) }}>
          <SegmentBar segments={brandSegs} format={(n) => money(n)} />
        </ChartCard>

        <ChartCard title="Value by rarity" table={{ head: ['Rarity', 'Value'], rows: a.rarity.map(([r, v]) => [r, money(v)]) }}>
          <HBars rows={a.rarity.map(([r, v]): BarRow => ({ label: r, value: v, display: money(v), sub: a.total ? `${((v / a.total) * 100).toFixed(1)}% of value` : undefined }))} />
        </ChartCard>

        <ChartCard title="Price distribution" subtitle="Copies by market price (bins start at the label)" table={{ head: ['Price', 'Copies'], rows: a.hist.map((h) => [h.range, h.value]) }}>
          <Columns data={a.hist} format={(n) => String(n)} height={170} />
        </ChartCard>

        <ChartCard title="Cards added per month" subtitle="Last 12 months" table={{ head: ['Month', 'Cards'], rows: a.months.map((m) => [m.full, m.value]) }}>
          <Columns data={a.months.map((m) => ({ label: m.label, value: m.value, tip: `${m.value} card${m.value === 1 ? '' : 's'} · ${m.full}` }))} format={(n) => String(n)} height={170} />
        </ChartCard>

        <ChartCard title="Top sets by value" table={{ head: ['Set', 'Value'], rows: a.setsRows.map(([s, v]) => [s, money(v)]) }}>
          <HBars rows={a.setsRows.map(([s, v]) => ({ label: s, value: v, display: money(v) }))} />
        </ChartCard>

        <ChartCard title="Condition" subtitle="Copies per condition" table={{ head: ['Condition', 'Copies'], rows: a.condition.map(([c, n]) => [c, n]) }}>
          <HBars rows={a.condition.map(([c, n]) => ({ label: c, value: n, display: String(n), sub: `${Math.round((n / a.qty) * 100)}% of copies` }))} />
        </ChartCard>

        <ChartCard title="Finishes" subtitle="Copies per finish" table={{ head: ['Finish', 'Copies'], rows: a.finishes.map(([f, n]) => [finishLabel(f), n]) }}>
          <HBars rows={a.finishes.map(([f, n]) => ({ label: finishLabel(f), value: n, display: String(n), sub: `${Math.round((n / a.qty) * 100)}% of copies` }))} />
        </ChartCard>

        {a.deckRows.length > 0 && (
          <ChartCard title="Deck values" table={{ head: ['Deck', 'Cards', 'Value'], rows: a.deckRows.map((d) => [d.name, d.n, money(d.value)]) }}>
            <HBars rows={a.deckRows.map((d) => ({ label: d.name, value: d.value, display: money(d.value), sub: `${d.n} card${d.n === 1 ? '' : 's'}` }))} />
          </ChartCard>
        )}

        <ChartCard title="Biggest movers" subtitle="Value change since each card was added">
          {a.gainers.length + a.losers.length === 0 ? (
            <div className="chart-empty faint">Movers appear once prices have refreshed at least twice.</div>
          ) : (
            <div className="movers-cols">
              {[{ t: 'Gainers', xs: a.gainers }, { t: 'Losers', xs: a.losers }].map(({ t, xs }) => (
                <div key={t}>
                  <div className="faint mover-head">{t}</div>
                  {xs.length === 0 && <div className="faint" style={{ fontSize: 13 }}>None yet</div>}
                  {xs.map(({ c, ch, d }) => (
                    <button key={c.id} className="list-row glass-lite mover" onClick={() => openDetail(c.id)}>
                      {c.imageSmall && <img src={c.imageSmall} alt="" loading="lazy" />}
                      <span className="grow" style={{ minWidth: 0 }}>
                        <div className="ellipsis" style={{ fontWeight: 700, fontSize: 13.5 }}>{c.name}</div>
                        <div className="faint ellipsis" style={{ fontSize: 12 }}>{c.setName}</div>
                      </span>
                      <span style={{ textAlign: 'right' }}>
                        <b>{d > 0 ? '+' : '−'}{money(Math.abs(d))}</b>
                        <div className="faint" style={{ fontSize: 12 }}>{pct(ch!)}</div>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </ChartCard>

        {a.pl.length > 0 && (
          <ChartCard title="Profit / loss by card" subtitle="Current value minus what you paid" table={{ head: ['Card', 'Paid', 'Value', 'P/L'], rows: a.pl.map(({ c, d }) => [c.name, money(purchaseUSD(c)! * c.quantity), money(cardValue(c)), money(d)]) }}>
            <div className="pl-list">
              {(() => {
                const m = Math.max(...a.pl.map((x) => Math.abs(x.d)), 1)
                return a.pl.map(({ c, d }, i) => (
                  <button key={c.id} className="pl-row" onClick={() => openDetail(c.id)}>
                    <span className="ellipsis pl-name">{c.name}</span>
                    <span className="pl-track">
                      <span className="pl-axis" />
                      <motion.span
                        className={`pl-bar ${d >= 0 ? 'pos' : 'neg'}`}
                        initial={{ width: 0 }}
                        whileInView={{ width: `${(Math.abs(d) / m) * 50}%` }}
                        viewport={{ once: true }}
                        transition={{ type: 'spring', stiffness: 100, damping: 20, delay: i * 0.04 }}
                      />
                    </span>
                    <b className="pl-val">{d >= 0 ? '+' : '−'}{money(Math.abs(d))}</b>
                  </button>
                ))
              })()}
            </div>
          </ChartCard>
        )}

        <ChartCard title="Price freshness" subtitle={lastRefresh ? `Last refresh ${timeAgo(lastRefresh)}` : 'Prices not refreshed yet'} table={{ head: ['Status', 'Cards'], rows: [['Under 24h', a.fresh.day], ['1–7 days', a.fresh.week], ['Older', a.fresh.old], ['Manual price', a.fresh.manual], ['No price', a.fresh.none]] }}>
          <div className="fresh-grid">
            {[
              { l: 'Under 24h', n: a.fresh.day },
              { l: '1–7 days', n: a.fresh.week },
              { l: 'Older', n: a.fresh.old },
              { l: 'Manual', n: a.fresh.manual },
              { l: 'No price', n: a.fresh.none },
            ].map((f) => (
              <div key={f.l} className="fresh-cell glass-lite">
                <b>{f.n}</b>
                <span className="faint">{f.l}</span>
                <span className="fresh-meter"><motion.span initial={{ width: 0 }} whileInView={{ width: `${freshTotal ? (f.n / freshTotal) * 100 : 0}%` }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 90, damping: 20 }} /></span>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>
    </div>
  )
}
