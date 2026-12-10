import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ExternalLink, Heart, Minus, Plus, RefreshCw, ShoppingBag, Trash2 } from 'lucide-react'
import { CONDITIONS, type CollectionCard, type Condition } from '../types'
import { priceChange, purchaseUSD, unitValue, useStore } from '../store'
import { convert, displayCurrency, toUSD } from '../lib/fx'
import { Sheet } from './Sheet'
import { Card3D } from './Card3D'
import { Sparkline } from './Sparkline'
import { toast } from './Toasts'
import { money, openExternal, pct, tap, timeAgo } from '../lib/util'
import { brandHex } from '../lib/brand'
import { backCandidates } from '../lib/backs'
import { FINISHES, finishFor, type Finish } from '../lib/finish'
import { PhotoStrip, PhysicalViewer } from './PhysicalPhotos'
import { ebayConfigured, ebayListings, ebayQuery, ebaySoldUrl, tcgplayerSearchUrl, type EbayListing } from '../lib/ebay'
import { useSize, useViewport } from '../lib/useSize'

export function CardDetail() {
  const id = useStore((s) => s.detailId)
  const close = useStore((s) => s.openDetail)
  const card = useStore((s) => s.cards.find((c) => c.id === s.detailId))
  return (
    <Sheet open={Boolean(id && card)} onClose={() => close(null)} title={card?.name ?? ''} maxWidth={1040}>
      {id && <DetailBody key={id} id={id} />}
    </Sheet>
  )
}

/** Bound to a fixed id so it stays stable while the sheet animates out. */
function DetailBody({ id }: { id: string }) {
  const card = useStore((s) => s.cards.find((c) => c.id === id))
  if (!card) return null
  return <DetailInner card={card} />
}

function DetailInner({ card }: { card: CollectionCard }) {
  const decks = useStore((s) => s.decks)
  const settings = useStore((s) => s.settings)
  const { updateCard, removeCard, refreshPrices, toggleDeck, setPrice } = useStore.getState()
  const refreshing = useStore((s) => s.refreshing)
  const stageRef = useRef<HTMLDivElement>(null)
  const { width: stageW } = useSize(stageRef)
  const vp = useViewport()
  const [ebay, setEbay] = useState<EbayListing[] | null>(null)
  const [ebayBusy, setEbayBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [mode, setMode] = useState<'3d' | 'photo'>('3d')
  const [photoIdx, setPhotoIdx] = useState(0)
  const [switching, setSwitching] = useState(false)
  const nPhotos = card.photos?.length ?? 0

  // cards saved before finishes/backs were tracked: fill those in quietly
  useEffect(() => {
    useStore.getState().ensureCatalogInfo(card.id).catch(() => undefined)
  }, [card.id])

  const finish: Finish = card.finish ?? finishFor(card.source, card.variant, card.variantLabel, card.rarity)
  const pickVariant = async (key: string) => {
    if (key === card.variant) return
    tap()
    setSwitching(true)
    try {
      await useStore.getState().changeVariant(card.id, key)
      toast('Finish updated and re-priced')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setSwitching(false)
    }
  }

  // fit the 3D card into both the column width and the visible height
  const maxH = Math.max(220, vp.h * (vp.w >= 720 ? 0.62 : 0.5))
  const cardW = Math.max(150, Math.min(stageW * 0.82, (maxH * 63) / 88, 380))

  const value = unitValue(card)
  const change = priceChange(card)
  const q = ebayQuery(card)

  const doEbay = async () => {
    setEbayBusy(true)
    try {
      const r = await ebayListings(settings, q)
      setEbay(r.listings)
      if (r.sources.length) {
        const base = card.price ?? { market: null, sources: [], updatedAt: Date.now() }
        const others = base.sources.filter((s) => !s.label.startsWith('eBay listings') && s.label !== 'eBay lowest listing')
        setPrice(card.id, { ...base, sources: [...others, ...r.sources], updatedAt: Date.now() })
        toast(`Found ${r.listings.length} live eBay listings`)
      } else toast('No matching eBay listings right now', 'info')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setEbayBusy(false)
    }
  }

  const numOrUndef = (v: string) => {
    const n = parseFloat(v)
    return Number.isFinite(n) && n >= 0 ? n : undefined
  }
  // prices the user typed are kept in the currency they typed them in; show them in today's display currency
  const cur = displayCurrency()
  const ownCur = card.priceCurrency ?? 'USD'
  const ownPrice = (v?: number) => (v == null ? '' : String(Math.round(convert(v, ownCur, cur) * 100) / 100))
  const setOwnPrice = (field: 'purchasePrice' | 'manualPrice', raw: string) => {
    const n = numOrUndef(raw)
    const other = field === 'purchasePrice' ? 'manualPrice' : 'purchasePrice'
    const otherV = card[other]
    const nextOther = otherV == null ? undefined : ownCur === cur ? otherV : Math.round(convert(otherV, ownCur, cur) * 100) / 100
    if (n === (ownPrice(card[field]) === '' ? undefined : parseFloat(ownPrice(card[field])))) return
    updateCard(card.id, { [field]: n, [other]: nextOther, priceCurrency: cur })
  }
  const paidUSD = purchaseUSD(card)

  return (
    <div className="detail">
      <div className="detail-stage" ref={stageRef}>
        <div className="segmented" role="tablist" aria-label="View">
          {(['3d', 'photo'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className="seg-btn" onClick={() => { tap(); setMode(m) }}>
              {mode === m && <motion.span layoutId="seg-pill" className="seg-pill" transition={{ type: 'spring', stiffness: 450, damping: 34 }} />}
              <span>{m === '3d' ? '3D card' : `My card${nPhotos ? ` (${nPhotos})` : ''}`}</span>
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {stageW > 0 && mode === '3d' && (
            <motion.div key="3d" style={{ width: '100%' }} initial={{ opacity: 0, rotateY: -30 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: 30 }} transition={{ duration: 0.25 }}>
              <Card3D
                front={card.imageLarge || card.imageSmall}
                backs={backCandidates(card)}
                brand={card.brand}
                brandColor={brandHex(card.brand)}
                width={Math.round(cardW)}
                finish={finish}
                reduced={settings.motion === 'reduced'}
                name={card.name}
              />
              <div className="faint" style={{ fontSize: 12, textAlign: 'center' }}>
                {FINISHES.find((f) => f.id === finish)?.label} finish · drag to spin · double-tap to flip
              </div>
            </motion.div>
          )}
          {stageW > 0 && mode === 'photo' && (
            <motion.div key="photo" style={{ width: '100%', display: 'flex', justifyContent: 'center' }} initial={{ opacity: 0, rotateY: 30 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: -30 }} transition={{ duration: 0.25 }}>
              <PhysicalViewer card={card} width={Math.round(cardW)} index={photoIdx} setIndex={setPhotoIdx} />
            </motion.div>
          )}
        </AnimatePresence>
        <PhotoStrip
          card={card}
          active={mode === 'photo' ? photoIdx : null}
          onPick={(i) => { setPhotoIdx(i); setMode('photo') }}
          onAdded={() => { setPhotoIdx(nPhotos); setMode('photo') }}
        />
      </div>

      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div className="row wrap" style={{ gap: 8 }}>
            <span className="tag" style={{ background: `${brandHex(card.brand)}33`, color: brandHex(card.brand) }}>{card.brand}</span>
            {card.variantLabel && <span className="tag">{card.variantLabel}</span>}
            {card.rarity && <span className="tag">{card.rarity}</span>}
          </div>
          <div className="muted" style={{ marginTop: 8, fontSize: 14 }}>
            {card.setName}
            {card.setCode ? ` (${card.setCode})` : ''}
            {card.number ? ` · #${card.number}` : ''}
          </div>
        </div>

        {card.source !== 'custom' && (card.variants?.length ?? 0) > 1 && (
          <div className="field">
            {card.source === 'yugioh' ? 'Printing' : 'Finish'}
            {card.variants!.length <= 6 && card.source !== 'yugioh' ? (
              <div className="chips" style={{ flexWrap: 'wrap' }} role="radiogroup" aria-label="Finish">
                {card.variants!.map((x) => (
                  <button key={x.key} className="chip" role="radio" aria-checked={card.variant === x.key} aria-pressed={card.variant === x.key} disabled={switching} onClick={() => pickVariant(x.key)}>
                    {card.variant === x.key && <motion.span layoutId={`dfinish-${card.id}`} className="chip-bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                    <span>{x.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <select className="input" value={card.variant} disabled={switching} onChange={(e) => pickVariant(e.target.value)}>
                {card.variants!.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </select>
            )}
          </div>
        )}
        {card.source === 'custom' && (
          <div className="field">
            Finish
            <div className="chips" style={{ flexWrap: 'wrap' }} role="radiogroup" aria-label="Finish">
              {FINISHES.map((f) => (
                <button key={f.id} className="chip" role="radio" aria-checked={finish === f.id} aria-pressed={finish === f.id} onClick={() => { tap(); updateCard(card.id, { finish: f.id }) }}>
                  {finish === f.id && <motion.span layoutId={`cfinish-${card.id}`} className="chip-bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="glass-lite panel">
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div className="grow">
              <div className="faint" style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>
                {card.manualPrice != null ? 'Your value' : 'Market value'}
              </div>
              <motion.div
                key={value ?? 'none'}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{ fontSize: 'clamp(28px, 7vw, 40px)', fontWeight: 800, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}
              >
                {money(value)}
              </motion.div>
              <div className="faint" style={{ fontSize: 12 }}>
                {change != null && <b className={change >= 0 ? 'up' : 'down'}>{pct(change)} </b>}
                {card.price ? `updated ${timeAgo(card.price.updatedAt)}` : 'no market data'}
                {card.quantity > 1 && value != null ? ` · ${money(value * card.quantity)} for ×${card.quantity}` : ''}
              </div>
            </div>
            {card.source !== 'custom' && (
              <button className="btn icon" aria-label="Refresh price" disabled={refreshing} onClick={() => { tap(); refreshPrices([card.id]).then(() => toast('Prices updated')) }}>
                <RefreshCw size={18} className={refreshing ? 'spin' : ''} />
              </button>
            )}
          </div>
          <div style={{ marginTop: 12 }}>
            <Sparkline points={card.history} height={90} />
          </div>
        </div>

        {card.price && card.price.sources.length > 0 && (
          <div>
            <h4 style={{ margin: '0 0 8px' }}>Prices by retailer</h4>
            <div className="price-list">
              {card.price.sources.map((s, i) => (
                <motion.button
                  key={s.label}
                  className="price-row glass-lite"
                  style={{ cursor: s.url ? 'pointer' : 'default', textAlign: 'left', width: '100%' }}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  onClick={() => s.url && openExternal(s.url)}
                >
                  <span className="row" style={{ gap: 8, minWidth: 0 }}>
                    <span className="ellipsis">{s.label}</span>
                    {s.kind === 'sold' && <span className="tag sold">sold</span>}
                    {s.kind === 'listing' && <span className="tag listing">listed</span>}
                  </span>
                  <span className="row" style={{ gap: 6 }}>
                    <b>{money(s.value, s.currency)}</b>
                    {s.currency !== cur && <span className="faint" style={{ fontSize: 12 }}>≈ {money(toUSD(s.value, s.currency))}</span>}
                    {s.url && <ExternalLink size={14} className="faint" />}
                  </span>
                </motion.button>
              ))}
            </div>
          </div>
        )}

        <div className="row wrap">
          <button className="btn primary" onClick={() => openExternal(ebaySoldUrl(q, settings.ebayMarketplace))}>
            <ShoppingBag size={16} /> eBay sold prices
          </button>
          <button className="btn" onClick={doEbay} disabled={ebayBusy || !ebayConfigured(settings)} title={ebayConfigured(settings) ? '' : 'Add eBay keys in Settings'}>
            <RefreshCw size={16} className={ebayBusy ? 'spin' : ''} /> Live eBay listings
          </button>
          <button className="btn" onClick={() => openExternal(tcgplayerSearchUrl(`${card.name} ${card.setName}`))}>
            TCGplayer <ExternalLink size={14} />
          </button>
          {card.links
            .filter((l) => l.label !== 'TCGplayer')
            .map((l) => (
              <button key={l.url} className="btn" onClick={() => openExternal(l.url)}>
                {l.label} <ExternalLink size={14} />
              </button>
            ))}
        </div>
        {!ebayConfigured(settings) && (
          <div className="faint" style={{ fontSize: 12, marginTop: -8 }}>
            Tip: add free eBay developer keys in Settings to pull live eBay listing prices into the app.
          </div>
        )}

        <AnimatePresence>
          {ebay && ebay.length > 0 && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
              <h4 style={{ margin: '0 0 8px' }}>Live eBay listings</h4>
              <div className="list">
                {ebay.map((l) => (
                  <button key={l.url} className="list-row glass-lite" style={{ textAlign: 'left', width: '100%' }} onClick={() => openExternal(l.url)}>
                    {l.image && <img src={l.image} alt="" loading="lazy" />}
                    <span className="grow ellipsis" style={{ fontSize: 13 }}>{l.title}</span>
                    <b>{money(l.price, l.currency)}</b>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="glass-lite panel">
          <h4 style={{ margin: '0 0 12px' }}>Your copy</h4>
          <div className="form-grid">
            <div className="field">
              Quantity
              <div className="row">
                <button className="btn icon" aria-label="Decrease" onClick={() => { tap(); updateCard(card.id, { quantity: Math.max(1, card.quantity - 1) }) }}>
                  <Minus size={16} />
                </button>
                <motion.b key={card.quantity} initial={{ scale: 1.4 }} animate={{ scale: 1 }} style={{ minWidth: 30, textAlign: 'center', fontSize: 18 }}>
                  {card.quantity}
                </motion.b>
                <button className="btn icon" aria-label="Increase" onClick={() => { tap(); updateCard(card.id, { quantity: card.quantity + 1 }) }}>
                  <Plus size={16} />
                </button>
              </div>
            </div>
            <label className="field">
              Condition
              <select className="input" value={card.condition} onChange={(e) => updateCard(card.id, { condition: e.target.value as Condition })}>
                {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="field">
              Grade (e.g. PSA 10)
              <input className="input" defaultValue={card.grade ?? ''} onBlur={(e) => updateCard(card.id, { grade: e.target.value.trim() || undefined })} />
            </label>
            <label className="field">
              Paid ({cur} each)
              <input className="input" inputMode="decimal" defaultValue={ownPrice(card.purchasePrice)} onBlur={(e) => setOwnPrice('purchasePrice', e.target.value)} />
            </label>
            <label className="field">
              {card.source === 'custom' ? `Value (${cur} each)` : `Override value (${cur} each)`}
              <input
                className="input"
                inputMode="decimal"
                placeholder={card.source === 'custom' ? '0.00' : 'Use market price'}
                defaultValue={ownPrice(card.manualPrice)}
                onBlur={(e) => setOwnPrice('manualPrice', e.target.value)}
              />
            </label>
          </div>
          <label className="field" style={{ marginTop: 14 }}>
            Notes
            <textarea className="input" defaultValue={card.notes ?? ''} onBlur={(e) => updateCard(card.id, { notes: e.target.value || undefined })} />
          </label>
          {decks.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="field" style={{ marginBottom: 8 }}>Decks</div>
              <div className="chips" style={{ flexWrap: 'wrap' }}>
                {decks.map((d) => {
                  const on = card.deckIds.includes(d.id)
                  return (
                    <button key={d.id} className="chip" aria-pressed={on} onClick={() => { tap(); toggleDeck(card.id, d.id) }}>
                      {on && <motion.span layoutId={`deckbg-${d.id}`} className="chip-bg" style={{ background: `${d.color}88` }} />}
                      <span className="dot" style={{ background: d.color }} />
                      <span>{d.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="row wrap" style={{ marginTop: 16, justifyContent: 'space-between' }}>
            <button className="btn" onClick={() => { tap(); updateCard(card.id, { favorite: !card.favorite }) }}>
              <Heart size={16} fill={card.favorite ? '#ff6b81' : 'none'} color={card.favorite ? '#ff6b81' : 'currentColor'} />
              {card.favorite ? 'Favourited' : 'Favourite'}
            </button>
            {confirmDelete ? (
              <div className="row">
                <button className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep</button>
                <button className="btn danger" onClick={() => { tap('heavy'); removeCard(card.id); toast('Card removed', 'info') }}>
                  <Trash2 size={16} /> Remove for good
                </button>
              </div>
            ) : (
              <button className="btn danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={16} /> Remove
              </button>
            )}
          </div>
          {paidUSD != null && value != null && (
            <div className="faint" style={{ fontSize: 13, marginTop: 12 }}>
              Gain/loss:{' '}
              <b className={value - paidUSD >= 0 ? 'up' : 'down'}>
                {money((value - paidUSD) * card.quantity)}
              </b>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
