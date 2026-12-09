import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion'
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Eye, Move, Plus, Search, Settings2, Sparkles, Trash2, X } from 'lucide-react'
import type { Binder, CollectionCard } from '../types'
import { cardValue, useStore } from '../store'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/Toasts'
import { useBackHandler } from '../lib/back'
import { useSize } from '../lib/useSize'
import { brandHex } from '../lib/brand'
import { hexToRgb, money, tap } from '../lib/util'

const COVER_COLORS = ['#3b4cca', '#c0392b', '#1e8449', '#7d3c98', '#d35400', '#17202a', '#b7950b', '#0e6655', '#c2185b', '#455a64']
const LAYOUTS = [
  { rows: 3, cols: 3, label: '9-pocket (3×3)' },
  { rows: 2, cols: 2, label: '4-pocket (2×2)' },
  { rows: 3, cols: 4, label: '12-pocket (3×4)' },
  { rows: 2, cols: 3, label: '6-pocket (2×3)' },
]

export function BinderView() {
  const binders = useStore((s) => s.binders)
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const open = binders.find((b) => b.id === openId)
  useBackHandler(Boolean(open), () => setOpenId(null))

  return (
    <AnimatePresence mode="wait">
      {open ? (
        <motion.div
          key={open.id}
          style={{ height: '100%' }}
          initial={{ opacity: 0, scale: 0.9, rotateY: -25 }}
          animate={{ opacity: 1, scale: 1, rotateY: 0 }}
          exit={{ opacity: 0, scale: 0.92, rotateY: 20 }}
          transition={{ type: 'spring', stiffness: 200, damping: 26 }}
        >
          <OpenBinder binder={open} onBack={() => setOpenId(null)} />
        </motion.div>
      ) : (
        <motion.div key="shelf" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          <Shelf binders={binders} onOpen={(id) => { tap('medium'); setOpenId(id) }} onCreate={() => setCreating(true)} />
          <BinderSettingsSheet open={creating} onClose={() => setCreating(false)} onCreated={(id) => setOpenId(id)} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Shelf({ binders, onOpen, onCreate }: { binders: Binder[]; onOpen: (id: string) => void; onCreate: () => void }) {
  const cards = useStore((s) => s.cards)
  return (
    <div>
      <div className="section-head">
        <h2>Your binders</h2>
        <button className="btn primary" onClick={onCreate}><Plus size={18} /> New binder</button>
      </div>
      {binders.length === 0 ? (
        <div className="empty glass">
          <BookOpen size={44} />
          <h3 style={{ margin: '6px 0' }}>No binders yet</h3>
          <div>Create a virtual binder and slot your cards into pocket pages — just like the real thing.</div>
          <button className="btn primary" style={{ marginTop: 18 }} onClick={onCreate}><Plus size={18} /> Create a binder</button>
        </div>
      ) : (
        <div className="binder-shelf" style={{ perspective: 1200 }}>
          {binders.map((b, i) => {
            const ids = Object.values(b.slots)
            const value = ids.reduce((s, id) => {
              const c = cards.find((x) => x.id === id)
              return s + (c ? cardValue(c) / c.quantity : 0)
            }, 0)
            const cover = cards.find((c) => c.id === ids[0])
            return (
              <motion.button
                key={b.id}
                className="binder-cover"
                style={{ background: `linear-gradient(150deg, ${b.color}, ${b.color}aa 60%, #0b0d1f)`, color: '#fff', font: 'inherit', textAlign: 'left' }}
                initial={{ opacity: 0, y: 30, rotateY: -30 }}
                animate={{ opacity: 1, y: 0, rotateY: 0 }}
                transition={{ type: 'spring', stiffness: 200, damping: 22, delay: i * 0.06 }}
                whileHover={{ rotateY: -14, y: -6, transition: { type: 'spring', stiffness: 300, damping: 20 } }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onOpen(b.id)}
              >
                {cover?.imageSmall && (
                  <img
                    src={cover.imageSmall}
                    alt=""
                    style={{ position: 'absolute', width: '46%', top: '12%', right: '12%', borderRadius: 6, transform: 'rotate(8deg)', boxShadow: '0 12px 24px rgba(0,0,0,.5)' }}
                  />
                )}
                <h3 className="ellipsis">{b.name}</h3>
                <small>
                  {ids.length} cards · {money(value)}
                </small>
              </motion.button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function OpenBinder({ binder, onBack }: { binder: Binder; onBack: () => void }) {
  const cards = useStore((s) => s.cards)
  const reduced = useStore((s) => s.settings.motion === 'reduced')
  const { placeInBinder, moveInBinder, updateBinder, openDetail } = useStore.getState()
  const stageRef = useRef<HTMLDivElement>(null)
  const { width: W, height: H } = useSize(stageRef)
  const perPage = binder.rows * binder.cols
  const maxSlot = Math.max(-1, ...Object.keys(binder.slots).map(Number))
  const pageCount = Math.max(binder.pageCount, Math.ceil((maxSlot + 1) / perPage), 2)

  // ---- choose single page vs two-page spread from the space we actually have
  const layout = useMemo(() => {
    const gapFor = (pw: number) => Math.max(4, pw * 0.06)
    const fit = (pages: number) => {
      const spine = pages === 2 ? 14 : 0
      const pageW = (W - spine) / pages
      // solve pocket width p with pad = 0.08p, gap = 0.06p
      const byW = pageW / (binder.cols + 0.16 + (binder.cols - 1) * 0.06)
      const byH = (H / (binder.rows * (88 / 63) + 0.16 + (binder.rows - 1) * 0.06))
      return Math.floor(Math.min(byW, byH))
    }
    const one = fit(1)
    const two = fit(2)
    const twoPage = W >= 520 && two >= one * 0.78
    const p = Math.max(40, twoPage ? two : one)
    return { twoPage, pocket: p, gap: gapFor(p), pad: Math.max(6, p * 0.08) }
  }, [W, H, binder.rows, binder.cols])

  const views = layout.twoPage ? Math.ceil(pageCount / 2) : pageCount
  const [view, setView] = useState(0)
  const [flip, setFlip] = useState<{ dir: 1 | -1; to: number } | null>(null)
  const rot = useMotionValue(0)
  const [picker, setPicker] = useState<number | null>(null)
  const [menu, setMenu] = useState<number | null>(null)
  const [moving, setMoving] = useState<number | null>(null)
  const [settings, setSettings] = useState(false)
  const [autofill, setAutofill] = useState(false)
  const pan = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  useBackHandler(moving != null, () => setMoving(null))

  // keep the current view valid when layout or page count changes
  useEffect(() => {
    setView((v) => Math.min(v, views - 1))
  }, [views])

  const pageW = layout.pocket * binder.cols + layout.gap * (binder.cols - 1) + layout.pad * 2
  const pageH = layout.pocket * (88 / 63) * binder.rows + layout.gap * (binder.rows - 1) + layout.pad * 2

  const go = (dir: 1 | -1) => {
    const to = view + dir
    if (flip || to < 0 || to >= views) return
    tap()
    if (reduced) {
      setView(to)
      return
    }
    setFlip({ dir, to })
  }

  // run the page-turn once the flipping page has mounted
  const twoPage = layout.twoPage
  useLayoutEffect(() => {
    if (!flip) return
    let cancelled = false
    rot.set(twoPage ? 0 : flip.dir === 1 ? 0 : -180)
    const a = animate(rot, twoPage ? (flip.dir === 1 ? -180 : 180) : flip.dir === 1 ? -180 : 0, {
      type: 'spring',
      stiffness: 70,
      damping: 16,
      mass: 0.9,
      restDelta: 0.5,
    })
    a.then(() => {
      if (cancelled) return
      setView(flip.to)
      setFlip(null)
    })
    return () => {
      cancelled = true
      a.stop()
    }
  }, [flip, rot, twoPage])

  const pagesFor = (v: number) => (layout.twoPage ? [v * 2, v * 2 + 1] : [v])

  const onPocket = (slot: number) => {
    if (moving != null) {
      moveInBinder(binder.id, moving, slot)
      tap('medium')
      setMoving(null)
      return
    }
    if (binder.slots[slot]) setMenu(slot)
    else setPicker(slot)
  }

  const renderPage = (page: number, side: 'left' | 'right' | 'single', interactive = true) => {
    const blank = page >= pageCount
    return (
      <div
        className={`page ${side}`}
        style={{
          width: pageW,
          height: pageH,
          gridTemplateColumns: `repeat(${binder.cols}, ${layout.pocket}px)`,
          gridAutoRows: 'min-content',
          ['--page-pad' as string]: `${layout.pad}px`,
          ['--pocket-gap' as string]: `${layout.gap}px`,
          pointerEvents: interactive ? undefined : 'none',
        }}
      >
        {!blank &&
          Array.from({ length: perPage }, (_, i) => {
            const slot = page * perPage + i
            const id = binder.slots[slot]
            const card = id ? cards.find((c) => c.id === id) : undefined
            return (
              <Pocket
                key={slot}
                card={card}
                selected={moving === slot}
                target={moving != null && moving !== slot}
                onClick={() => onPocket(slot)}
              />
            )
          })}
        {!blank && (
          <span className="faint" style={{ position: 'absolute', bottom: Math.max(2, layout.pad * 0.15), [side === 'left' ? 'left' : 'right']: layout.pad, fontSize: 10, fontWeight: 700 }}>
            {page + 1}
          </span>
        )}
      </div>
    )
  }

  const cur = pagesFor(view)
  const next = flip ? pagesFor(flip.to) : cur
  const filled = Object.keys(binder.slots).length
  const value = Object.values(binder.slots).reduce((s, id) => {
    const c = cards.find((x) => x.id === id)
    return s + (c ? cardValue(c) / c.quantity : 0)
  }, 0)

  let stage: React.ReactNode
  if (layout.twoPage) {
    const [l, r] = cur
    const [nl, nr] = next
    const staticLeft = flip?.dir === -1 ? nl : l
    const staticRight = flip?.dir === 1 ? nr : r
    stage = (
      <div className="spread two" style={{ width: pageW * 2, height: pageH }}>
        {renderPage(staticLeft, 'left', !flip)}
        {renderPage(staticRight, 'right', !flip)}
        <div className="rings">{Array.from({ length: 4 }, (_, i) => <i key={i} />)}</div>
        {flip && (
          <motion.div
            className="flip-page"
            style={{
              width: pageW,
              left: flip.dir === 1 ? pageW : 0,
              transformOrigin: flip.dir === 1 ? 'left center' : 'right center',
              rotateY: rot,
            }}
          >
            <div className="side">{renderPage(flip.dir === 1 ? r : l, flip.dir === 1 ? 'right' : 'left', false)}</div>
            <div className="side" style={{ transform: 'rotateY(180deg)' }}>
              {renderPage(flip.dir === 1 ? nl : nr, flip.dir === 1 ? 'left' : 'right', false)}
            </div>
          </motion.div>
        )}
      </div>
    )
  } else {
    const p = cur[0]
    const np = next[0]
    stage = (
      <div className="spread" style={{ width: pageW, height: pageH }}>
        {renderPage(flip?.dir === 1 ? np : p, 'single', !flip)}
        {flip && (
          <motion.div className="flip-page" style={{ width: pageW, left: 0, transformOrigin: 'left center', rotateY: rot }}>
            <div className="side">{renderPage(flip.dir === 1 ? p : np, 'single', false)}</div>
            <div className="side" style={{ transform: 'rotateY(180deg)' }}>
              <div className="page single" style={{ width: pageW, height: pageH }} />
            </div>
          </motion.div>
        )}
      </div>
    )
  }

  const label = layout.twoPage
    ? `Pages ${cur[0] + 1}–${Math.min(cur[1] + 1, pageCount)} of ${pageCount}`
    : `Page ${cur[0] + 1} of ${pageCount}`

  return (
    <div className="binder-view" style={{ ['--binder-rgb' as string]: hexToRgb(binder.color) }}>
      <div className="row" style={{ flexShrink: 0, marginBottom: 6 }}>
        <button className="btn icon" onClick={onBack} aria-label="Back to shelf"><ArrowLeft size={18} /></button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="ellipsis" style={{ fontWeight: 800, fontSize: 18 }}>{binder.name}</div>
          <div className="faint ellipsis" style={{ fontSize: 12 }}>
            {filled} cards · {money(value)}
          </div>
        </div>
        <button className="btn sm" aria-label="Auto-fill" onClick={() => setAutofill(true)}><Sparkles size={15} /><span className="hide-compact">Auto-fill</span></button>
        <button className="btn sm icon" onClick={() => setSettings(true)} aria-label="Binder settings"><Settings2 size={16} /></button>
      </div>

      <AnimatePresence>
        {moving != null && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="glass row" style={{ padding: '8px 12px', marginBottom: 6, fontSize: 13, flexShrink: 0 }}>
            <Move size={16} />
            <span className="grow">Tap any pocket to move the card there (turn pages as needed).</span>
            <button className="btn sm" onClick={() => setMoving(null)}><X size={14} /> Cancel</button>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className="binder-stage"
        ref={stageRef}
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => (pan.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const s = pan.current
          pan.current = null
          if (!s) return
          const dx = e.clientX - s.x
          const dy = e.clientY - s.y
          swiped.current = Math.abs(dx) > 12
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1)
        }}
        onPointerCancel={() => (pan.current = null)}
        onClickCapture={(e) => {
          // a swipe (or a tap mid page-turn) must not also count as a tap on a pocket
          if (flip || swiped.current) e.stopPropagation()
          swiped.current = false
        }}
      >
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{W > 0 && H > 0 && stage}</div>
      </div>

      <div className="binder-controls">
        <button className="btn icon" onClick={() => go(-1)} disabled={view === 0 || Boolean(flip)} aria-label="Previous page"><ChevronLeft size={20} /></button>
        <span className="page-indicator">{label}</span>
        <button className="btn icon" onClick={() => go(1)} disabled={view >= views - 1 || Boolean(flip)} aria-label="Next page"><ChevronRight size={20} /></button>
        {view >= views - 1 && (
          <button className="btn sm" onClick={() => { updateBinder(binder.id, { pageCount: pageCount + (layout.twoPage ? 2 : 1) }); toast('Page added') }}>
            <Plus size={15} /> Page
          </button>
        )}
      </div>

      <CardPicker
        open={picker != null}
        binder={binder}
        onClose={() => setPicker(null)}
        onPick={(id) => {
          if (picker == null) return
          placeInBinder(binder.id, picker, id)
          tap('medium')
          setPicker(null)
        }}
      />

      <Sheet open={menu != null} onClose={() => setMenu(null)} title={menu != null ? cards.find((c) => c.id === binder.slots[menu])?.name ?? 'Pocket' : ''} maxWidth={420}>
        <div className="list">
          <button className="list-row glass-lite" onClick={() => { const id = menu != null ? binder.slots[menu] : undefined; setMenu(null); if (id) openDetail(id) }}>
            <Eye size={18} /> View in 3D & prices
          </button>
          <button className="list-row glass-lite" onClick={() => { setMoving(menu); setMenu(null) }}>
            <Move size={18} /> Move to another pocket
          </button>
          <button className="list-row glass-lite" onClick={() => { const s = menu; setMenu(null); if (s != null) setPicker(s) }}>
            <Search size={18} /> Swap for another card
          </button>
          <button className="list-row glass-lite" style={{ color: '#ffb3c0' }} onClick={() => { if (menu != null) placeInBinder(binder.id, menu, null); setMenu(null); tap() }}>
            <Trash2 size={18} /> Take out of binder
          </button>
        </div>
      </Sheet>

      <BinderSettingsSheet open={settings} binder={binder} onClose={() => setSettings(false)} onDeleted={onBack} />
      <AutoFillSheet open={autofill} binder={binder} perPage={perPage} onClose={() => setAutofill(false)} />
    </div>
  )
}

function Pocket({ card, selected, target, onClick }: { card?: CollectionCard; selected: boolean; target: boolean; onClick: () => void }) {
  return (
    <motion.button
      className={`pocket ${selected ? 'selected' : ''} ${target ? 'drop' : ''}`}
      style={{ padding: 0, font: 'inherit' }}
      whileTap={{ scale: 0.93 }}
      onClick={onClick}
      aria-label={card ? card.name : 'Empty pocket'}
    >
      <AnimatePresence mode="popLayout">
        {card ? (
          <motion.img
            key={card.id}
            src={card.imageSmall}
            alt=""
            loading="lazy"
            initial={{ y: -40, opacity: 0, rotate: -6, scale: 1.1 }}
            animate={{ y: 0, opacity: 1, rotate: 0, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          />
        ) : (
          <motion.span key="empty" className="plus" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Plus size={18} /></motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

function CardPicker({ open, binder, onClose, onPick }: { open: boolean; binder: Binder; onClose: () => void; onPick: (id: string) => void }) {
  const cards = useStore((s) => s.cards)
  const [q, setQ] = useState('')
  const [hideUsed, setHideUsed] = useState(true)
  const used = useMemo(() => new Set(Object.values(binder.slots)), [binder.slots])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return cards
      .filter((c) => (!hideUsed || !used.has(c.id)) && (!t || `${c.name} ${c.setName} ${c.brand}`.toLowerCase().includes(t)))
      .slice(0, 120)
  }, [cards, q, hideUsed, used])
  return (
    <Sheet open={open} onClose={onClose} title="Choose a card" maxWidth={760}>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="input grow" placeholder="Search your collection" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="chip" aria-pressed={hideUsed} onClick={() => setHideUsed((h) => !h)}>
          {hideUsed && <span className="chip-bg" />}
          <span>Hide placed</span>
        </button>
      </div>
      {cards.length === 0 ? (
        <div className="empty">Add cards to your collection first.</div>
      ) : list.length === 0 ? (
        <div className="empty">No matching cards.</div>
      ) : (
        <div className="card-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}>
          {list.map((c, i) => (
            <motion.button
              key={c.id}
              className="tile glass-lite"
              style={{ padding: 6, font: 'inherit', color: 'inherit' }}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: Math.min(i, 20) * 0.015 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => onPick(c.id)}
            >
              <span className="brand-badge" style={{ background: brandHex(c.brand), color: brandHex(c.brand), top: 4, left: 4 }} />
              <div className="tile-art">{c.imageSmall ? <img src={c.imageSmall} alt="" loading="lazy" /> : <div className="placeholder-art">{c.name}</div>}</div>
              <div className="tile-name ellipsis" style={{ fontSize: 11.5 }}>{c.name}</div>
            </motion.button>
          ))}
        </div>
      )}
    </Sheet>
  )
}

function AutoFillSheet({ open, binder, perPage, onClose }: { open: boolean; binder: Binder; perPage: number; onClose: () => void }) {
  const cards = useStore((s) => s.cards)
  const decks = useStore((s) => s.decks)
  const [filter, setFilter] = useState('all')
  const brands = useMemo(() => Array.from(new Set(cards.map((c) => c.brand))), [cards])
  const sets = useMemo(() => Array.from(new Set(cards.map((c) => `${c.brand}|${c.setName}`))), [cards])

  const run = () => {
    const used = new Set(Object.values(binder.slots))
    const [kind, val] = filter.split('::')
    const pool = cards
      .filter((c) => !used.has(c.id))
      .filter((c) =>
        kind === 'all' ? true : kind === 'brand' ? c.brand === val : kind === 'set' ? `${c.brand}|${c.setName}` === val : c.deckIds.includes(val),
      )
      .sort((a, b) => a.setName.localeCompare(b.setName) || (parseInt(a.number ?? '') || 0) - (parseInt(b.number ?? '') || 0) || a.name.localeCompare(b.name))
    if (!pool.length) {
      toast('No unplaced cards match', 'info')
      return
    }
    const slots = { ...binder.slots }
    let i = 0
    let placed = 0
    for (const c of pool) {
      while (slots[i]) i++
      slots[i] = c.id
      placed++
    }
    const maxSlot = Math.max(...Object.keys(slots).map(Number))
    const pageCount = Math.max(binder.pageCount, Math.ceil((maxSlot + 1) / perPage))
    useStore.setState((s) => ({ binders: s.binders.map((b) => (b.id === binder.id ? { ...b, slots, pageCount } : b)) }))
    tap('heavy')
    toast(`Placed ${placed} cards`)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Auto-fill binder" maxWidth={480}>
      <p className="muted" style={{ marginTop: 0, fontSize: 13.5 }}>Fill empty pockets in set and number order with cards not already in this binder.</p>
      <label className="field">
        Cards to add
        <select className="input" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">Everything in my collection</option>
          <optgroup label="Brand">{brands.map((b) => <option key={b} value={`brand::${b}`}>{b}</option>)}</optgroup>
          <optgroup label="Set">{sets.map((s) => <option key={s} value={`set::${s}`}>{s.split('|')[1]} ({s.split('|')[0]})</option>)}</optgroup>
          {decks.length > 0 && <optgroup label="Deck">{decks.map((d) => <option key={d.id} value={`deck::${d.id}`}>{d.name}</option>)}</optgroup>}
        </select>
      </label>
      <button className="btn primary" style={{ marginTop: 16, width: '100%' }} onClick={run}><Sparkles size={16} /> Fill pockets</button>
    </Sheet>
  )
}

function BinderSettingsSheet({ open, binder, onClose, onCreated, onDeleted }: { open: boolean; binder?: Binder; onClose: () => void; onCreated?: (id: string) => void; onDeleted?: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={binder ? 'Binder settings' : 'New binder'} maxWidth={520}>
      {open && <BinderForm binder={binder} onClose={onClose} onCreated={onCreated} onDeleted={onDeleted} />}
    </Sheet>
  )
}

function BinderForm({ binder, onClose, onCreated, onDeleted }: { binder?: Binder; onClose: () => void; onCreated?: (id: string) => void; onDeleted?: () => void }) {
  const { addBinder, updateBinder, removeBinder } = useStore.getState()
  const [name, setName] = useState(binder?.name ?? '')
  const [color, setColor] = useState(binder?.color ?? COVER_COLORS[0])
  const [layout, setLayout] = useState(LAYOUTS.findIndex((l) => l.rows === (binder?.rows ?? 3) && l.cols === (binder?.cols ?? 3)))
  const [confirm, setConfirm] = useState(false)
  const l = LAYOUTS[Math.max(0, layout)]

  const save = () => {
    if (binder) {
      updateBinder(binder.id, { name: name.trim() || binder.name, color, rows: l.rows, cols: l.cols })
      toast('Binder updated')
    } else {
      const id = addBinder(name, color, l.rows, l.cols)
      tap('heavy')
      toast('Binder created')
      onCreated?.(id)
    }
    onClose()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <motion.div
        className="binder-cover"
        style={{ width: 130, alignSelf: 'center', background: `linear-gradient(150deg, ${color}, ${color}aa 60%, #0b0d1f)` }}
        key={color}
        initial={{ rotateY: -40, scale: 0.9 }}
        animate={{ rotateY: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 14 }}
      >
        <h3 className="ellipsis" style={{ fontSize: 14 }}>{name || 'My Binder'}</h3>
      </motion.div>
      <label className="field">
        Name
        <input className="input" value={name} placeholder="My Binder" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="field">
        Cover colour
        <div className="swatches">
          {COVER_COLORS.map((c) => (
            <button key={c} className="swatch" style={{ background: c }} aria-pressed={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <label className="field">
        Pocket pages
        <select className="input" value={Math.max(0, layout)} onChange={(e) => setLayout(Number(e.target.value))}>
          {LAYOUTS.map((x, i) => <option key={x.label} value={i}>{x.label}</option>)}
        </select>
      </label>
      <button className="btn primary" onClick={save}>{binder ? 'Save' : <><Plus size={16} /> Create binder</>}</button>
      {binder && (confirm ? (
        <div className="row">
          <button className="btn grow" onClick={() => setConfirm(false)}>Keep it</button>
          <button className="btn danger grow" onClick={() => { removeBinder(binder.id); onClose(); onDeleted?.(); toast('Binder deleted — your cards are still in your collection', 'info') }}>Delete binder</button>
        </div>
      ) : (
        <button className="btn danger" onClick={() => setConfirm(true)}><Trash2 size={16} /> Delete binder</button>
      ))}
    </div>
  )
}
