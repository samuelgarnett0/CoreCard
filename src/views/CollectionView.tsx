import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, FolderPlus, Layers, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { CollectionCard, Deck } from '../types'
import { cardValue, priceChange, useStore } from '../store'
import { CardTile } from '../components/CardTile'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/Toasts'
import { brandHex } from '../lib/brand'
import { money, tap } from '../lib/util'

type Group = 'brand' | 'set' | 'deck' | 'none'
type Sort = 'value' | 'name' | 'added' | 'change'
const DECK_COLORS = ['#7c9cff', '#ff6b81', '#4ade9b', '#ffb347', '#c084fc', '#36e0c8', '#f472b6', '#facc15']

export function CollectionView() {
  const cards = useStore((s) => s.cards)
  const decks = useStore((s) => s.decks)
  const openDetail = useStore((s) => s.openDetail)
  const setView = useStore((s) => s.setView)
  const [brand, setBrand] = useState<string>('all')
  const [deck, setDeck] = useState<string>('all')
  const [group, setGroup] = useState<Group>('brand')
  const [sort, setSort] = useState<Sort>('value')
  const [q, setQ] = useState('')
  const [deckSheet, setDeckSheet] = useState(false)

  const brands = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of cards) m.set(c.brand, (m.get(c.brand) ?? 0) + c.quantity)
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1])
  }, [cards])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = cards.filter(
      (c) =>
        (brand === 'all' || c.brand === brand) &&
        (deck === 'all' || (deck === 'fav' ? c.favorite : c.deckIds.includes(deck))) &&
        (!term || `${c.name} ${c.setName} ${c.setCode ?? ''} ${c.number ?? ''} ${c.rarity ?? ''}`.toLowerCase().includes(term)),
    )
    const sorter: Record<Sort, (a: CollectionCard, b: CollectionCard) => number> = {
      value: (a, b) => cardValue(b) - cardValue(a),
      name: (a, b) => a.name.localeCompare(b.name),
      added: (a, b) => b.addedAt - a.addedAt,
      change: (a, b) => (priceChange(b) ?? -Infinity) - (priceChange(a) ?? -Infinity),
    }
    return list.sort(sorter[sort])
  }, [cards, brand, deck, q, sort])

  const sections = useMemo(() => {
    if (group === 'none') return [{ key: 'all', title: 'All cards', color: undefined as string | undefined, cards: filtered }]
    const m = new Map<string, { key: string; title: string; color?: string; cards: CollectionCard[] }>()
    const push = (key: string, title: string, color: string | undefined, c: CollectionCard) => {
      if (!m.has(key)) m.set(key, { key, title, color, cards: [] })
      m.get(key)!.cards.push(c)
    }
    for (const c of filtered) {
      if (group === 'brand') push(c.brand, c.brand, brandHex(c.brand), c)
      else if (group === 'set') push(`${c.brand}|${c.setName}`, `${c.setName}`, brandHex(c.brand), c)
      else {
        const ds = c.deckIds.map((id) => decks.find((d) => d.id === id)).filter(Boolean) as Deck[]
        if (!ds.length) push('~none', 'Not in a deck', undefined, c)
        for (const d of ds) push(d.id, d.name, d.color, c)
      }
    }
    return Array.from(m.values()).sort((a, b) =>
      a.key === '~none' ? 1 : b.key === '~none' ? -1 : b.cards.reduce((s, c) => s + cardValue(c), 0) - a.cards.reduce((s, c) => s + cardValue(c), 0),
    )
  }, [filtered, group, decks])

  if (!cards.length) {
    return (
      <div className="empty glass">
        <Layers size={44} />
        <h3 style={{ margin: '6px 0' }}>Your collection is empty</h3>
        <div>Search for a card to log it with images and live prices.</div>
        <button className="btn primary" style={{ marginTop: 18 }} onClick={() => setView('search')}>
          <Plus size={18} /> Add your first card
        </button>
      </div>
    )
  }

  return (
    <div>
      <div className="glass row" style={{ padding: '4px 6px 4px 16px', borderRadius: 18 }}>
        <Search size={18} className="muted" />
        <input className="input" style={{ background: 'transparent', border: 0, boxShadow: 'none' }} placeholder="Filter your cards" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter collection" />
      </div>

      <div className="chips" style={{ marginTop: 12 }} aria-label="Brands">
        <Chip on={brand === 'all'} onClick={() => setBrand('all')} id="brand">All brands</Chip>
        {brands.map(([b, n]) => (
          <Chip key={b} on={brand === b} onClick={() => setBrand(b)} id="brand" color={brandHex(b)}>
            {b} <span className="faint">{n}</span>
          </Chip>
        ))}
      </div>

      <div className="chips" style={{ marginTop: 4 }} aria-label="Decks">
        <Chip on={deck === 'all'} onClick={() => setDeck('all')} id="deck">All decks</Chip>
        <Chip on={deck === 'fav'} onClick={() => setDeck('fav')} id="deck" color="#ff6b81">Favourites</Chip>
        {decks.map((d) => (
          <Chip key={d.id} on={deck === d.id} onClick={() => setDeck(d.id)} id="deck" color={d.color}>{d.name}</Chip>
        ))}
        <button className="chip" onClick={() => setDeckSheet(true)}>
          <FolderPlus size={14} /> <span>Decks</span>
        </button>
      </div>

      <div className="row wrap" style={{ marginTop: 8 }}>
        <label className="field grow" style={{ minWidth: 140 }}>
          Group by
          <select className="input" value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            <option value="brand">Brand</option>
            <option value="set">Set</option>
            <option value="deck">Deck</option>
            <option value="none">No grouping</option>
          </select>
        </label>
        <label className="field grow" style={{ minWidth: 140 }}>
          Sort by
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="value">Value</option>
            <option value="change">Biggest movers</option>
            <option value="added">Recently added</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 && <div className="empty">No cards match those filters.</div>}

      {sections.map((s) => (
        <CollectionSection key={s.key} title={s.title} color={s.color} cards={s.cards} onOpen={openDetail} />
      ))}

      <DeckManager open={deckSheet} onClose={() => setDeckSheet(false)} />
    </div>
  )
}

function Chip({ on, onClick, children, id, color }: { on: boolean; onClick: () => void; children: React.ReactNode; id: string; color?: string }) {
  return (
    <button className="chip" aria-pressed={on} onClick={() => { tap(); onClick() }}>
      {on && <motion.span layoutId={`chip-${id}`} className="chip-bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
      {color && <span className="dot" style={{ background: color }} />}
      <span>{children}</span>
    </button>
  )
}

const PAGE = 60

function CollectionSection({ title, color, cards, onOpen }: { title: string; color?: string; cards: CollectionCard[]; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(true)
  const [limit, setLimit] = useState(PAGE)
  const total = cards.reduce((s, c) => s + cardValue(c), 0)
  const count = cards.reduce((s, c) => s + c.quantity, 0)
  return (
    <section className="section">
      <button className="section-head" style={{ width: '100%', background: 'none', border: 0, cursor: 'pointer', padding: 0, textAlign: 'left' }} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {color && <span className="dot" style={{ background: color, width: 12, height: 12, boxShadow: `0 0 12px ${color}` }} />}
        <h2 className="ellipsis">{title}</h2>
        <span className="muted" style={{ fontSize: 13 }}>{count} cards · <b>{money(total)}</b></span>
        <motion.span animate={{ rotate: open ? 0 : -90 }}><ChevronDown size={18} /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            style={{ overflow: 'hidden', padding: '4px 4px 8px', margin: '-4px -4px 0' }}
          >
            <div className="card-grid">
              <AnimatePresence mode="popLayout">
                {cards.slice(0, limit).map((c, i) => (
                  <CardTile key={c.id} card={c} onOpen={onOpen} index={i} />
                ))}
              </AnimatePresence>
            </div>
            {cards.length > limit && (
              <div style={{ textAlign: 'center', marginTop: 14 }}>
                <button className="btn" onClick={() => setLimit((l) => l + PAGE)}>Show {Math.min(PAGE, cards.length - limit)} more</button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function DeckManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const decks = useStore((s) => s.decks)
  const cards = useStore((s) => s.cards)
  const { addDeck, renameDeck, removeDeck } = useStore.getState()
  const [name, setName] = useState('')
  const [color, setColor] = useState(DECK_COLORS[0])
  const [editing, setEditing] = useState<string | null>(null)

  const create = () => {
    if (!name.trim()) return
    addDeck(name, color)
    tap('medium')
    toast(`Deck “${name.trim()}” created`)
    setName('')
    setColor(DECK_COLORS[(decks.length + 1) % DECK_COLORS.length])
  }

  return (
    <Sheet open={open} onClose={onClose} title="Decks" maxWidth={560}>
      <p className="muted" style={{ marginTop: 0, fontSize: 13.5 }}>
        Group cards into decks (or any list — trade binder, wishlist, graded…). A card can belong to several decks.
      </p>
      <div className="glass-lite panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <input className="input" placeholder="New deck name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
        <div className="swatches">
          {DECK_COLORS.map((c) => (
            <button key={c} className="swatch" style={{ background: c }} aria-pressed={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} />
          ))}
        </div>
        <button className="btn primary" onClick={create} disabled={!name.trim()}><Plus size={16} /> Create deck</button>
      </div>
      <div className="list" style={{ marginTop: 16 }}>
        <AnimatePresence>
          {decks.map((d) => {
            const n = cards.filter((c) => c.deckIds.includes(d.id)).reduce((s, c) => s + c.quantity, 0)
            return (
              <motion.div key={d.id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="list-row glass-lite" style={{ cursor: 'default' }}>
                <span className="dot" style={{ background: d.color, width: 14, height: 14, marginLeft: 6 }} />
                {editing === d.id ? (
                  <input
                    className="input grow"
                    autoFocus
                    defaultValue={d.name}
                    onBlur={(e) => { renameDeck(d.id, e.target.value.trim() || d.name); setEditing(null) }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                ) : (
                  <span className="grow ellipsis"><b>{d.name}</b> <span className="faint">· {n} cards</span></span>
                )}
                <button className="btn sm icon ghost" aria-label="Rename deck" onClick={() => setEditing(d.id)}><Pencil size={16} /></button>
                <button className="btn sm icon ghost" aria-label="Delete deck" onClick={() => { removeDeck(d.id); toast('Deck deleted — cards stay in your collection', 'info') }}><Trash2 size={16} /></button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </Sheet>
  )
}
