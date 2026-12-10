import { displayCurrency } from '../lib/fx'
import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Camera, ImagePlus, Search, Plus } from 'lucide-react'
import { CONDITIONS, type Condition } from '../types'
import { GAMES } from '../lib/apis'
import { CUSTOM_BRANDS } from '../lib/brand'
import { useStore } from '../store'
import { Sheet } from './Sheet'
import { toast } from './Toasts'
import { fileToDataUrl, openExternal, tap } from '../lib/util'
import { imageSearchUrl } from '../lib/ebay'

export function ManualCardSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add any card" maxWidth={760}>
      {open && <ManualBody onDone={onClose} />}
    </Sheet>
  )
}

const ALL_BRANDS = [...CUSTOM_BRANDS.slice(0, -1), ...GAMES.map((g) => g.brand), 'Other']

function ManualBody({ onDone }: { onDone: () => void }) {
  const decks = useStore((s) => s.decks)
  const addCustom = useStore((s) => s.addCustom)
  const [brand, setBrand] = useState('Topps')
  const [otherBrand, setOtherBrand] = useState('')
  const [name, setName] = useState('')
  const [series, setSeries] = useState('')
  const [number, setNumber] = useState('')
  const [rarity, setRarity] = useState('')
  const [image, setImage] = useState('')
  const [back, setBack] = useState('')
  const [value, setValue] = useState('')
  const [paid, setPaid] = useState('')
  const [qty, setQty] = useState('1')
  const [condition, setCondition] = useState<Condition>('Near Mint')
  const [grade, setGrade] = useState('')
  const [deckIds, setDeckIds] = useState<string[]>([])
  const [imgErr, setImgErr] = useState(false)
  const frontFile = useRef<HTMLInputElement>(null)
  const cameraFile = useRef<HTMLInputElement>(null)
  const backFile = useRef<HTMLInputElement>(null)

  const pick = async (f: File | undefined, which: 'front' | 'back') => {
    if (!f) return
    try {
      const url = await fileToDataUrl(f)
      if (which === 'front') {
        setImage(url)
        setImgErr(false)
      } else setBack(url)
    } catch (e) {
      toast((e as Error).message, 'err')
    }
  }

  const finalBrand = brand === 'Other' ? otherBrand.trim() || 'Other' : brand
  const num = (s: string) => {
    const n = parseFloat(s)
    return Number.isFinite(n) && n >= 0 ? n : undefined
  }

  const submit = () => {
    if (!name.trim()) {
      toast('Give the card a name first', 'err')
      return
    }
    addCustom({
      source: 'custom',
      name: name.trim(),
      brand: finalBrand,
      setName: series.trim() || finalBrand,
      number: number.trim() || undefined,
      rarity: rarity.trim() || undefined,
      imageSmall: imgErr ? '' : image.trim(),
      imageLarge: imgErr ? '' : image.trim(),
      imageBack: back || undefined,
      quantity: Math.max(1, Math.round(num(qty) ?? 1)),
      condition,
      grade: grade.trim() || undefined,
      purchasePrice: num(paid),
      manualPrice: num(value),
      priceCurrency: displayCurrency(),
      deckIds,
      links: [],
    })
    tap('heavy')
    toast(`${name.trim()} added`)
    onDone()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
        For sports cards and any brand without a public price feed. Use “eBay sold prices” on the card afterwards to check what it’s selling for.
      </p>
      <div className="form-grid">
        <label className="field">
          Brand
          <select className="input" value={brand} onChange={(e) => setBrand(e.target.value)}>
            {ALL_BRANDS.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        {brand === 'Other' && (
          <label className="field">
            Brand name
            <input className="input" value={otherBrand} onChange={(e) => setOtherBrand(e.target.value)} placeholder="e.g. Metazoo" />
          </label>
        )}
        <label className="field">
          Card name *
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Michael Jordan Rookie" />
        </label>
        <label className="field">
          Set / series
          <input className="input" value={series} onChange={(e) => setSeries(e.target.value)} placeholder="e.g. 1986 Fleer" />
        </label>
        <label className="field">
          Card number
          <input className="input" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="#57" />
        </label>
        <label className="field">
          Rarity / parallel
          <input className="input" value={rarity} onChange={(e) => setRarity(e.target.value)} placeholder="e.g. Refractor /99" />
        </label>
      </div>

      <div className="glass-lite panel">
        <div className="row wrap" style={{ alignItems: 'flex-start' }}>
          <motion.div
            className="tile-art"
            style={{ width: 110, flexShrink: 0 }}
            animate={{ rotateY: image ? 0 : 12 }}
          >
            {image && !imgErr ? (
              <img src={image} alt="" onError={() => setImgErr(true)} />
            ) : (
              <div className="placeholder-art">{imgErr ? 'Image could not load' : 'No image yet'}</div>
            )}
          </motion.div>
          <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 200 }}>
            <label className="field">
              Image URL
              {image.startsWith('data:') ? (
                <div className="row">
                  <span className="grow muted" style={{ fontSize: 14 }}>Photo from this device</span>
                  <button className="btn sm" onClick={() => setImage('')}>Clear</button>
                </div>
              ) : (
                <input className="input" value={image} onChange={(e) => { setImage(e.target.value); setImgErr(false) }} placeholder="https://…" inputMode="url" />
              )}
            </label>
            <div className="row wrap">
              <button className="btn sm" onClick={() => cameraFile.current?.click()}><Camera size={15} /> Take photo</button>
              <button className="btn sm" onClick={() => frontFile.current?.click()}><ImagePlus size={15} /> Choose photo</button>
              <button className="btn sm" onClick={() => openExternal(imageSearchUrl(`${finalBrand} ${series} ${name}`.trim()))} disabled={!name.trim()}>
                <Search size={15} /> Find image online
              </button>
              <button className="btn sm" onClick={() => backFile.current?.click()}><ImagePlus size={15} /> {back ? 'Back photo ✓' : 'Back photo'}</button>
            </div>
          </div>
        </div>
        <input ref={frontFile} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0], 'front'); e.target.value = '' }} />
        <input ref={cameraFile} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0], 'front'); e.target.value = '' }} />
        <input ref={backFile} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0], 'back'); e.target.value = '' }} />
      </div>

      <div className="form-grid">
        <label className="field">
          Value each ({displayCurrency()})
          <input className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0.00" />
        </label>
        <label className="field">
          Paid each ({displayCurrency()})
          <input className="input" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0.00" />
        </label>
        <label className="field">
          Quantity
          <input className="input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label className="field">
          Condition
          <select className="input" value={condition} onChange={(e) => setCondition(e.target.value as Condition)}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">
          Grade
          <input className="input" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="e.g. BGS 9.5" />
        </label>
      </div>

      {decks.length > 0 && (
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {decks.map((d) => {
            const on = deckIds.includes(d.id)
            return (
              <button key={d.id} className="chip" aria-pressed={on} onClick={() => setDeckIds((x) => (on ? x.filter((i) => i !== d.id) : [...x, d.id]))}>
                {on && <motion.span layoutId={`mdeck-${d.id}`} className="chip-bg" style={{ background: `${d.color}88` }} />}
                <span className="dot" style={{ background: d.color }} />
                <span>{d.name}</span>
              </button>
            )
          })}
        </div>
      )}

      <motion.button className="btn primary" style={{ minHeight: 52, fontSize: 16 }} whileTap={{ scale: 0.96 }} onClick={submit}>
        <Plus size={18} /> Add card
      </motion.button>
    </div>
  )
}
