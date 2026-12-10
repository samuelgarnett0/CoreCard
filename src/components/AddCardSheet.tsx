import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Minus, Plus } from 'lucide-react'
import type { CatalogCard, Condition } from '../types'
import { CONDITIONS } from '../types'
import { priceFor } from '../lib/apis'
import { useStore } from '../store'
import { Sheet } from './Sheet'
import { Card3D } from './Card3D'
import { toast } from './Toasts'
import { displayCurrency, toUSD } from '../lib/fx'
import { money, tap } from '../lib/util'
import { brandHex } from '../lib/brand'
import { backCandidates } from '../lib/backs'
import { FINISHES, finishFor } from '../lib/finish'
import { useViewport } from '../lib/useSize'

export function AddCardSheet({ card, onClose }: { card: CatalogCard | null; onClose: () => void }) {
  return (
    <Sheet open={Boolean(card)} onClose={onClose} title={card ? `Add ${card.name}` : ''} maxWidth={860}>
      {card && <AddBody key={card.sourceId} card={card} onDone={onClose} />}
    </Sheet>
  )
}

function AddBody({ card, onDone }: { card: CatalogCard; onDone: () => void }) {
  const decks = useStore((s) => s.decks)
  const reduced = useStore((s) => s.settings.motion === 'reduced')
  const addFromCatalog = useStore((s) => s.addFromCatalog)
  const vp = useViewport()
  const [variant, setVariant] = useState(card.variants[0]?.key)
  const [qty, setQty] = useState(1)
  const [condition, setCondition] = useState<Condition>('Near Mint')
  const [grade, setGrade] = useState('')
  const [paid, setPaid] = useState('')
  const [deckIds, setDeckIds] = useState<string[]>([])
  const [added, setAdded] = useState(false)

  const snap = useMemo(() => priceFor(card, variant), [card, variant])
  const v = card.variants.find((x) => x.key === variant)
  const finish = finishFor(card.source, variant, v?.label, v?.rarity ?? card.rarity)
  const wide = vp.w >= 720
  const cardW = Math.round(Math.min(wide ? 300 : vp.w * 0.55, ((vp.h * (wide ? 0.55 : 0.36)) * 63) / 88))

  const submit = () => {
    const p = parseFloat(paid)
    addFromCatalog(card, {
      variant,
      quantity: qty,
      condition,
      grade: grade.trim() || undefined,
      purchasePrice: Number.isFinite(p) && p >= 0 ? p : undefined,
      deckIds,
    })
    tap('heavy')
    setAdded(true)
    toast(`${card.name} added to your collection`)
    setTimeout(onDone, 650)
  }

  return (
    <div className="detail">
      <div className="detail-stage">
        <Card3D
          front={card.imageLarge}
          backs={backCandidates(card)}
          brand={card.brand}
          brandColor={brandHex(card.brand)}
          width={Math.max(140, cardW)}
          finish={finish}
          reduced={reduced}
          name={card.name}
        />
        <motion.div key={finish} className="faint" style={{ fontSize: 12 }} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
          {FINISHES.find((f) => f.id === finish)?.label} finish · drag to spin
        </motion.div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
        <div className="muted" style={{ fontSize: 14 }}>
          {v?.setName ?? card.setName}
          {card.number ? ` · #${card.number}` : ''}
          {(v?.rarity ?? card.rarity) ? ` · ${v?.rarity ?? card.rarity}` : ''}
        </div>
        <div className="glass-lite panel row">
          <div className="grow">
            <div className="faint" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em' }}>Market value</div>
            <motion.div key={variant} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} style={{ fontSize: 28, fontWeight: 800 }}>
              {money(snap.market)}
            </motion.div>
          </div>
          <div className="faint" style={{ fontSize: 12, textAlign: 'right' }}>
            {snap.sources.slice(0, 3).map((s) => (
              <div key={s.label}>
                {s.label}: <b className="muted">{money(s.value, s.currency)}</b>{s.currency !== displayCurrency() && <span> ≈ {money(toUSD(s.value, s.currency))}</span>}
              </div>
            ))}
          </div>
        </div>

        {card.variants.length > 1 && card.variants.length <= 6 && card.source !== 'yugioh' && (
          <div className="field">
            Finish
            <div className="chips" style={{ flexWrap: 'wrap' }} role="radiogroup" aria-label="Finish">
              {card.variants.map((x) => (
                <button key={x.key} className="chip" role="radio" aria-checked={variant === x.key} aria-pressed={variant === x.key} onClick={() => { tap(); setVariant(x.key) }}>
                  {variant === x.key && <motion.span layoutId="finish-chip" className="chip-bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                  <span>{x.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {card.variants.length > 1 && (card.variants.length > 6 || card.source === 'yugioh') && (
          <label className="field">
            {card.source === 'yugioh' ? 'Printing' : 'Finish'}
            <select className="input" value={variant} onChange={(e) => setVariant(e.target.value)}>
              {card.variants.map((x) => (
                <option key={x.key} value={x.key}>{x.label}</option>
              ))}
            </select>
          </label>
        )}

        <div className="form-grid">
          <div className="field">
            Quantity
            <div className="row">
              <button className="btn icon" aria-label="Decrease" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus size={16} /></button>
              <motion.b key={qty} initial={{ scale: 1.4 }} animate={{ scale: 1 }} style={{ minWidth: 30, textAlign: 'center', fontSize: 18 }}>{qty}</motion.b>
              <button className="btn icon" aria-label="Increase" onClick={() => setQty((q) => q + 1)}><Plus size={16} /></button>
            </div>
          </div>
          <label className="field">
            Condition
            <select className="input" value={condition} onChange={(e) => setCondition(e.target.value as Condition)}>
              {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            Grade (optional)
            <input className="input" placeholder="e.g. PSA 10" value={grade} onChange={(e) => setGrade(e.target.value)} />
          </label>
          <label className="field">
            Paid each ({displayCurrency()}, optional)
            <input className="input" inputMode="decimal" placeholder="0.00" value={paid} onChange={(e) => setPaid(e.target.value)} />
          </label>
        </div>

        {decks.length > 0 && (
          <div>
            <div className="field" style={{ marginBottom: 8 }}>Add to decks</div>
            <div className="chips" style={{ flexWrap: 'wrap' }}>
              {decks.map((d) => {
                const on = deckIds.includes(d.id)
                return (
                  <button key={d.id} className="chip" aria-pressed={on} onClick={() => setDeckIds((x) => (on ? x.filter((i) => i !== d.id) : [...x, d.id]))}>
                    {on && <motion.span layoutId={`adddeck-${d.id}`} className="chip-bg" style={{ background: `${d.color}88` }} />}
                    <span className="dot" style={{ background: d.color }} />
                    <span>{d.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <motion.button className="btn primary" style={{ minHeight: 52, fontSize: 16 }} onClick={submit} disabled={added} whileTap={{ scale: 0.96 }}>
          {added ? (
            <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} className="row" style={{ gap: 8 }}>
              <Check size={20} /> Added
            </motion.span>
          ) : (
            <>
              <Plus size={18} /> Add to collection
            </>
          )}
        </motion.button>
      </div>
    </div>
  )
}
