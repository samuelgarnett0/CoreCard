import type { CatalogCard, CardPrintOption, PriceSnapshot, PriceSource } from '../types'
import { getJSON } from './http'
import { scryfallBackUrl } from './backs'

export type Game = CatalogCard['source']

export const GAMES: { id: Game; label: string; brand: string; color: string }[] = [
  { id: 'pokemon', label: 'Pokémon', brand: 'Pokémon', color: '#d28e05' },
  { id: 'mtg', label: 'Magic: The Gathering', brand: 'Magic: The Gathering', color: '#e76624' },
  { id: 'yugioh', label: 'Yu-Gi-Oh!', brand: 'Yu-Gi-Oh!', color: '#9887ef' },
  { id: 'lorcana', label: 'Disney Lorcana', brand: 'Disney Lorcana', color: '#338ced' },
]

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

const titleCase = (k: string) =>
  k
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/^1st/, '1st')
    .replace(/\b\w/g, (c) => c.toUpperCase())

/* ------------------------------------------------------------------ */
/* Pokémon TCG API                                                     */
/* ------------------------------------------------------------------ */
interface PkmPriceRow { low?: number | null; mid?: number | null; high?: number | null; market?: number | null }
interface PkmCard {
  id: string
  name: string
  number: string
  rarity?: string
  set: { id: string; name: string; ptcgoCode?: string; printedTotal?: number; releaseDate?: string }
  images: { small: string; large: string }
  tcgplayer?: { url?: string; updatedAt?: string; prices?: Record<string, PkmPriceRow> }
  cardmarket?: { url?: string; updatedAt?: string; prices?: Record<string, number | null> }
}

const PKM_SELECT = 'id,name,number,rarity,set,images,tcgplayer,cardmarket'

function normPokemon(c: PkmCard): CatalogCard {
  const keys = Object.keys(c.tcgplayer?.prices ?? {})
  const variants: CardPrintOption[] = keys.length
    ? keys.map((k) => ({ key: k, label: titleCase(k) }))
    : [{ key: 'default', label: 'Standard' }]
  const links = [{ label: 'Pokémon TCG API', url: `https://pokemontcg.io/` }]
  if (c.tcgplayer?.url) links.push({ label: 'TCGplayer', url: c.tcgplayer.url })
  if (c.cardmarket?.url) links.push({ label: 'Cardmarket', url: c.cardmarket.url })
  return {
    source: 'pokemon',
    sourceId: c.id,
    name: c.name,
    brand: 'Pokémon',
    setName: c.set.name,
    setCode: c.set.ptcgoCode ?? c.set.id.toUpperCase(),
    number: c.set.printedTotal ? `${c.number}/${c.set.printedTotal}` : c.number,
    rarity: c.rarity,
    imageSmall: c.images.small,
    imageLarge: c.images.large,
    releaseDate: c.set.releaseDate?.replace(/\//g, '-'),
    variants,
    links,
    raw: c,
  }
}

function pricePokemon(card: CatalogCard, variant?: string): PriceSnapshot {
  const c = card.raw as PkmCard
  const sources: PriceSource[] = []
  const rows = c.tcgplayer?.prices ?? {}
  const key = variant && rows[variant] ? variant : Object.keys(rows)[0]
  const row = key ? rows[key] : undefined
  const url = c.tcgplayer?.url
  if (row) {
    const m = num(row.market), lo = num(row.low), mid = num(row.mid), hi = num(row.high)
    if (m) sources.push({ label: 'TCGplayer market', value: m, currency: 'USD', url, kind: 'sold' })
    if (lo) sources.push({ label: 'TCGplayer low', value: lo, currency: 'USD', url, kind: 'listing' })
    if (mid) sources.push({ label: 'TCGplayer mid', value: mid, currency: 'USD', url, kind: 'listing' })
    if (hi) sources.push({ label: 'TCGplayer high', value: hi, currency: 'USD', url, kind: 'listing' })
  }
  const cm = c.cardmarket?.prices ?? {}
  const reverse = (key ?? '').toLowerCase().includes('reverse')
  const cmUrl = c.cardmarket?.url
  const trend = num(reverse ? cm.reverseHoloTrend : cm.trendPrice)
  const avg30 = num(reverse ? cm.reverseHoloAvg30 : cm.avg30)
  const avgSell = num(reverse ? cm.reverseHoloSell : cm.averageSellPrice)
  if (trend) sources.push({ label: 'Cardmarket trend', value: trend, currency: 'EUR', url: cmUrl, kind: 'market' })
  if (avgSell) sources.push({ label: 'Cardmarket avg. sold', value: avgSell, currency: 'EUR', url: cmUrl, kind: 'sold' })
  if (avg30) sources.push({ label: 'Cardmarket 30-day avg.', value: avg30, currency: 'EUR', url: cmUrl, kind: 'sold' })
  const market = row ? num(row.market) ?? num(row.mid) ?? num(row.low) : null
  return { market, sources, updatedAt: Date.now() }
}

async function searchPokemon(q: string, signal?: AbortSignal): Promise<CatalogCard[]> {
  const clean = q.replace(/["\\]/g, '').trim()
  const params = new URLSearchParams({
    q: `name:"${clean}*"`,
    pageSize: '36',
    orderBy: '-set.releaseDate',
    select: PKM_SELECT,
  })
  const res = await getJSON<{ data: PkmCard[] }>(`https://api.pokemontcg.io/v2/cards?${params}`, { signal })
  return res.data.map(normPokemon)
}

async function getPokemon(id: string): Promise<CatalogCard> {
  const res = await getJSON<{ data: PkmCard }>(
    `https://api.pokemontcg.io/v2/cards/${encodeURIComponent(id)}?select=${PKM_SELECT}`,
  )
  return normPokemon(res.data)
}

/* ------------------------------------------------------------------ */
/* Scryfall (Magic: The Gathering)                                     */
/* ------------------------------------------------------------------ */
interface ScryImages { small: string; normal: string; large: string; png: string }
interface ScryCard {
  id: string
  name: string
  set: string
  set_name: string
  collector_number: string
  rarity: string
  released_at?: string
  finishes?: string[]
  image_uris?: ScryImages
  card_faces?: { name: string; image_uris?: ScryImages }[]
  prices: Record<string, string | null>
  card_back_id?: string
  scryfall_uri: string
  purchase_uris?: Record<string, string>
}

function normScryfall(c: ScryCard): CatalogCard {
  const front = c.image_uris ?? c.card_faces?.[0]?.image_uris
  const back = c.image_uris ? undefined : c.card_faces?.[1]?.image_uris
  const finishes = c.finishes?.length ? c.finishes : ['nonfoil']
  const labels: Record<string, string> = { nonfoil: 'Non-foil', foil: 'Foil', etched: 'Etched foil', glossy: 'Glossy' }
  const links = [{ label: 'Scryfall', url: c.scryfall_uri }]
  if (c.purchase_uris?.tcgplayer) links.push({ label: 'TCGplayer', url: c.purchase_uris.tcgplayer })
  if (c.purchase_uris?.cardmarket) links.push({ label: 'Cardmarket', url: c.purchase_uris.cardmarket })
  return {
    source: 'mtg',
    sourceId: c.id,
    name: c.name,
    brand: 'Magic: The Gathering',
    setName: c.set_name,
    setCode: c.set.toUpperCase(),
    number: c.collector_number,
    rarity: c.rarity ? c.rarity[0].toUpperCase() + c.rarity.slice(1) : undefined,
    imageSmall: front?.normal ?? front?.small ?? '',
    imageLarge: front?.large ?? front?.png ?? front?.normal ?? '',
    imageBack: back?.large ?? back?.normal,
    cardBackUrl: c.card_back_id ? scryfallBackUrl(c.card_back_id) : undefined,
    releaseDate: c.released_at,
    variants: finishes.map((f) => ({ key: f, label: labels[f] ?? titleCase(f) })),
    links,
    raw: c,
  }
}

function priceScryfall(card: CatalogCard, variant?: string): PriceSnapshot {
  const c = card.raw as ScryCard
  const p = c.prices ?? {}
  const v = variant ?? card.variants[0]?.key ?? 'nonfoil'
  const usdKey = v === 'foil' ? 'usd_foil' : v === 'etched' ? 'usd_etched' : 'usd'
  const eurKey = v === 'foil' ? 'eur_foil' : v === 'etched' ? 'eur_etched' : 'eur'
  const sources: PriceSource[] = []
  const usd = num(p[usdKey])
  const eur = num(p[eurKey])
  if (usd) sources.push({ label: 'TCGplayer market', value: usd, currency: 'USD', url: c.purchase_uris?.tcgplayer, kind: 'market' })
  if (eur) sources.push({ label: 'Cardmarket trend', value: eur, currency: 'EUR', url: c.purchase_uris?.cardmarket, kind: 'market' })
  return { market: usd, sources, updatedAt: Date.now() }
}

async function searchScryfall(q: string, signal?: AbortSignal): Promise<CatalogCard[]> {
  const params = new URLSearchParams({ q: q.trim(), unique: 'prints', order: 'released', dir: 'desc' })
  const res = await getJSON<{ data?: ScryCard[]; object: string }>(
    `https://api.scryfall.com/cards/search?${params}`,
    { signal, allow: [404] },
  )
  return (res.data ?? []).slice(0, 60).map(normScryfall).filter((c) => c.imageSmall)
}

async function getScryfall(id: string): Promise<CatalogCard> {
  return normScryfall(await getJSON<ScryCard>(`https://api.scryfall.com/cards/${encodeURIComponent(id)}`))
}

/* ------------------------------------------------------------------ */
/* YGOPRODeck (Yu-Gi-Oh!)                                              */
/* ------------------------------------------------------------------ */
interface YgoCard {
  id: number
  name: string
  type: string
  ygoprodeck_url?: string
  card_sets?: { set_name: string; set_code: string; set_rarity: string; set_price: string }[]
  card_images: { id: number; image_url: string; image_url_small: string }[]
  card_prices?: Record<string, string>[]
}

function normYgo(c: YgoCard): CatalogCard {
  const sets = c.card_sets ?? []
  const seen = new Set<string>()
  const variants: CardPrintOption[] = []
  for (const s of sets) {
    const key = `${s.set_code}|${s.set_rarity}`
    if (seen.has(key)) continue
    seen.add(key)
    variants.push({ key, label: `${s.set_code} · ${s.set_rarity}`, setName: s.set_name, setCode: s.set_code, rarity: s.set_rarity })
  }
  if (!variants.length) variants.push({ key: 'default', label: 'Any printing' })
  const img = c.card_images[0]
  const first = variants[0]
  return {
    source: 'yugioh',
    sourceId: String(c.id),
    name: c.name,
    brand: 'Yu-Gi-Oh!',
    setName: first.setName ?? c.type,
    setCode: first.setCode,
    rarity: first.rarity,
    imageSmall: img?.image_url_small ?? '',
    imageLarge: img?.image_url ?? '',
    variants,
    links: c.ygoprodeck_url ? [{ label: 'YGOPRODeck', url: c.ygoprodeck_url }] : [],
    raw: c,
  }
}

function priceYgo(card: CatalogCard, variant?: string): PriceSnapshot {
  const c = card.raw as YgoCard
  const p = c.card_prices?.[0] ?? {}
  const sources: PriceSource[] = []
  let printing: number | null = null
  if (variant && variant !== 'default') {
    const [code, rarity] = variant.split('|')
    const s = c.card_sets?.find((x) => x.set_code === code && x.set_rarity === rarity)
    printing = num(s?.set_price)
    if (printing) sources.push({ label: `TCGplayer (${code})`, value: printing, currency: 'USD', kind: 'market' })
  }
  const add = (label: string, key: string, currency: 'USD' | 'EUR', kind: PriceSource['kind']) => {
    const v = num(p[key])
    if (v) sources.push({ label, value: v, currency, kind })
  }
  add('eBay (lowest card listing)', 'ebay_price', 'USD', 'listing')
  add('TCGplayer (any printing)', 'tcgplayer_price', 'USD', 'market')
  add('Amazon', 'amazon_price', 'USD', 'listing')
  add('CoolStuffInc', 'coolstuffinc_price', 'USD', 'listing')
  add('Cardmarket', 'cardmarket_price', 'EUR', 'market')
  const market = printing ?? num(p.tcgplayer_price) ?? num(p.ebay_price)
  return { market, sources, updatedAt: Date.now() }
}

async function searchYgo(q: string, signal?: AbortSignal): Promise<CatalogCard[]> {
  const params = new URLSearchParams({ fname: q.trim(), num: '36', offset: '0' })
  const res = await getJSON<{ data?: YgoCard[] }>(`https://db.ygoprodeck.com/api/v7/cardinfo.php?${params}`, {
    signal,
    allow: [400],
  })
  return (res.data ?? []).map(normYgo)
}

async function getYgo(id: string): Promise<CatalogCard> {
  const res = await getJSON<{ data: YgoCard[] }>(
    `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${encodeURIComponent(id)}`,
  )
  return normYgo(res.data[0])
}

/* ------------------------------------------------------------------ */
/* Lorcast (Disney Lorcana)                                            */
/* ------------------------------------------------------------------ */
interface LorcanaCard {
  id: string
  name: string
  version?: string | null
  rarity?: string
  collector_number: string
  released_at?: string
  set: { code: string; name: string }
  image_uris: { digital: { small: string; normal: string; large: string } }
  prices?: { usd?: number | string | null; usd_foil?: number | string | null }
  tcgplayer_id?: number | null
  purchase_uris?: { tcgplayer?: string }
}

function normLorcana(c: LorcanaCard): CatalogCard {
  const variants: CardPrintOption[] = [{ key: 'normal', label: 'Normal' }]
  variants.push({ key: 'foil', label: 'Foil' })
  const links = [{ label: 'Lorcast', url: 'https://lorcast.com/' }]
  if (c.purchase_uris?.tcgplayer) links.push({ label: 'TCGplayer', url: c.purchase_uris.tcgplayer })
  return {
    source: 'lorcana',
    sourceId: c.id,
    name: c.version ? `${c.name} – ${c.version}` : c.name,
    brand: 'Disney Lorcana',
    setName: c.set.name,
    setCode: c.set.code,
    number: c.collector_number,
    rarity: c.rarity?.replace(/_/g, ' '),
    imageSmall: c.image_uris.digital.normal,
    imageLarge: c.image_uris.digital.large,
    releaseDate: c.released_at,
    variants,
    links,
    raw: c,
  }
}

function priceLorcana(card: CatalogCard, variant?: string): PriceSnapshot {
  const c = card.raw as LorcanaCard
  const v = variant === 'foil' ? num(c.prices?.usd_foil) : num(c.prices?.usd)
  const sources: PriceSource[] = v
    ? [{ label: `TCGplayer${variant === 'foil' ? ' foil' : ''}`, value: v, currency: 'USD', url: c.purchase_uris?.tcgplayer, kind: 'market' }]
    : []
  return { market: v, sources, updatedAt: Date.now() }
}

async function searchLorcana(q: string, signal?: AbortSignal): Promise<CatalogCard[]> {
  const res = await getJSON<{ results?: LorcanaCard[] }>(
    `https://api.lorcast.com/v0/cards/search?q=${encodeURIComponent(q.trim())}`,
    { signal },
  )
  return (res.results ?? []).slice(0, 60).map(normLorcana)
}

async function getLorcana(id: string): Promise<CatalogCard> {
  return normLorcana(await getJSON<LorcanaCard>(`https://api.lorcast.com/v0/cards/${encodeURIComponent(id)}`))
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */
const searchers = { pokemon: searchPokemon, mtg: searchScryfall, yugioh: searchYgo, lorcana: searchLorcana }
const getters = { pokemon: getPokemon, mtg: getScryfall, yugioh: getYgo, lorcana: getLorcana }
const pricers = { pokemon: pricePokemon, mtg: priceScryfall, yugioh: priceYgo, lorcana: priceLorcana }

export function searchCards(game: Game, q: string, signal?: AbortSignal) {
  return searchers[game](q, signal)
}

export function fetchCard(game: Game, id: string) {
  return getters[game](id)
}

export function priceFor(card: CatalogCard, variant?: string): PriceSnapshot {
  return pricers[card.source](card, variant)
}
