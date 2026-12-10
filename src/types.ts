export type Source = 'pokemon' | 'mtg' | 'yugioh' | 'lorcana' | 'custom'

export interface PriceSource {
  label: string
  value: number
  /** ISO 4217 code, e.g. USD, EUR, GBP */
  currency: string
  url?: string
  /** true when the figure is a real sold/transaction average rather than a listing price */
  kind?: 'market' | 'listing' | 'sold' | 'manual'
}

export interface PriceSnapshot {
  /** Primary USD market value used for totals and ticker */
  market: number | null
  sources: PriceSource[]
  updatedAt: number
}

export interface PricePoint {
  t: number
  v: number
}

export interface CardPrintOption {
  /** label shown to the user, e.g. "Holofoil" or "LOB-EN001 · Ultra Rare" */
  label: string
  key: string
  /** printing-specific overrides (used by Yu-Gi-Oh! set printings) */
  setName?: string
  setCode?: string
  rarity?: string
}

/** A normalised card from any remote catalogue. */
export interface CatalogCard {
  source: Exclude<Source, 'custom'>
  sourceId: string
  name: string
  brand: string
  setName: string
  setCode?: string
  number?: string
  rarity?: string
  imageSmall: string
  imageLarge: string
  imageBack?: string
  /** official generic back for this printing (e.g. Scryfall card_back_id) */
  cardBackUrl?: string
  releaseDate?: string
  /** finishes/variants available for pricing */
  variants: CardPrintOption[]
  links: { label: string; url: string }[]
  /** raw pricing info, priced per variant via priceFor() */
  raw: unknown
}

export type Condition = 'Mint' | 'Near Mint' | 'Lightly Played' | 'Moderately Played' | 'Heavily Played' | 'Damaged'
export const CONDITIONS: Condition[] = ['Mint', 'Near Mint', 'Lightly Played', 'Moderately Played', 'Heavily Played', 'Damaged']

export interface CollectionCard {
  id: string
  source: Source
  sourceId?: string
  name: string
  brand: string
  setName: string
  setCode?: string
  number?: string
  rarity?: string
  imageSmall: string
  imageLarge: string
  imageBack?: string
  cardBackUrl?: string
  variant?: string
  variantLabel?: string
  /** printings/finishes this card is available in (from its catalogue) */
  variants?: CardPrintOption[]
  /** manual finish, used for cards without catalogue variants */
  finish?: import('./lib/finish').Finish
  /** ids of physical-card photos stored in IndexedDB */
  photos?: { id: string; side: 'front' | 'back' | 'other'; addedAt: number }[]
  quantity: number
  condition: Condition
  grade?: string
  purchasePrice?: number
  manualPrice?: number
  /** currency purchasePrice / manualPrice were entered in (USD when absent) */
  priceCurrency?: string
  notes?: string
  deckIds: string[]
  favorite?: boolean
  addedAt: number
  price: PriceSnapshot | null
  history: PricePoint[]
  links: { label: string; url: string }[]
}

export interface Deck {
  id: string
  name: string
  brand?: string
  color: string
  createdAt: number
}

export interface Binder {
  id: string
  name: string
  color: string
  /** pockets per page (rows x cols) */
  rows: number
  cols: number
  pageCount: number
  /** slot index -> collection card id */
  slots: Record<number, string>
  createdAt: number
}

export interface Settings {
  blur: number // px
  opacity: number // 0..1 panel alpha
  saturation: number // percent
  tint: string // hex
  accent: string // hex
  frost: boolean // grain/noise overlay
  border: number // 0..1 border highlight alpha
  radius: number
  motion: 'full' | 'reduced'
  orbs: boolean
  tickerSpeed: number // seconds per loop
  autoRefreshMin: number // 0 = off
  /** Optional eBay developer keys (Browse API). Stored only on this device. */
  ebayClientId: string
  ebayClientSecret: string
  ebayMarketplace: string
  /** display currency (ISO 4217); market prices are stored in USD and converted */
  currency: string
}
