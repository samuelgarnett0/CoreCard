import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import type { Binder, CatalogCard, CollectionCard, Condition, Deck, PricePoint, PriceSnapshot, Settings } from './types'
import { fetchCard, priceFor } from './lib/apis'
import { uid } from './lib/util'
import { FALLBACK_RATES, displayCurrency, fetchRates, setFx, toUSD, type FxState } from './lib/fx'
import { deletePhoto, loadPhoto, putPhoto, savePhoto } from './lib/photos'

const idbStorage: StateStorage = {
  getItem: async (name) => (await idbGet<string>(name)) ?? null,
  setItem: async (name, value) => idbSet(name, value),
  removeItem: async (name) => idbDel(name),
}

export const DEFAULT_SETTINGS: Settings = {
  blur: 22,
  opacity: 0.14,
  saturation: 160,
  tint: '#ffffff',
  accent: '#7c9cff',
  frost: true,
  border: 0.28,
  radius: 22,
  motion: 'full',
  orbs: true,
  tickerSpeed: 40,
  autoRefreshMin: 30,
  ebayClientId: '',
  ebayClientSecret: '',
  ebayMarketplace: 'EBAY_GB',
  currency: 'GBP',
}

export type View = 'home' | 'search' | 'collection' | 'stats' | 'binder' | 'settings'

const HISTORY_MAX = 120

function withSnapshot(card: CollectionCard, snap: PriceSnapshot): CollectionCard {
  const history = [...card.history]
  if (snap.market != null) {
    const last = history[history.length - 1]
    // keep one point per ~hour unless the value changed
    if (!last || last.v !== snap.market || snap.updatedAt - last.t > 3_600_000) {
      history.push({ t: snap.updatedAt, v: snap.market })
    }
  }
  return { ...card, price: snap, history: history.slice(-HISTORY_MAX) }
}

export interface AddOptions {
  variant?: string
  quantity: number
  condition: Condition
  grade?: string
  purchasePrice?: number
  deckIds: string[]
  notes?: string
}

interface State {
  hydrated: boolean
  view: View
  settings: Settings
  cards: CollectionCard[]
  /** total collection value over time (for the value ticker and analytics) */
  valueHistory: PricePoint[]
  /** exchange rates (units per USD) */
  fx: FxState
  refreshFx: (force?: boolean) => Promise<void>
  decks: Deck[]
  binders: Binder[]
  refreshing: boolean
  lastRefresh: number
  refreshErrors: number
  detailId: string | null

  setView: (v: View) => void
  openDetail: (id: string | null) => void
  updateSettings: (p: Partial<Settings>) => void
  resetSettings: () => void

  addFromCatalog: (c: CatalogCard, o: AddOptions) => string
  addCustom: (c: Omit<CollectionCard, 'id' | 'addedAt' | 'history' | 'price'>) => string
  updateCard: (id: string, p: Partial<CollectionCard>) => void
  removeCard: (id: string) => void
  setPrice: (id: string, snap: PriceSnapshot) => void
  refreshPrices: (ids?: string[]) => Promise<void>
  /** switch a catalogue card to another finish/printing and re-price it */
  changeVariant: (id: string, variant: string) => Promise<void>
  /** fill in variants/back for cards saved before those fields existed */
  ensureCatalogInfo: (id: string) => Promise<void>
  addPhotos: (cardId: string, dataUrls: string[], side: 'front' | 'back' | 'other') => Promise<string[]>
  removePhoto: (cardId: string, photoId: string) => Promise<void>
  setPhotoSide: (cardId: string, photoId: string, side: 'front' | 'back' | 'other') => void

  addDeck: (name: string, color: string, brand?: string) => string
  renameDeck: (id: string, name: string, color?: string) => void
  removeDeck: (id: string) => void
  toggleDeck: (cardId: string, deckId: string) => void

  addBinder: (name: string, color: string, rows: number, cols: number) => string
  updateBinder: (id: string, p: Partial<Omit<Binder, 'id' | 'slots'>>) => void
  removeBinder: (id: string) => void
  placeInBinder: (binderId: string, slot: number, cardId: string | null) => void
  moveInBinder: (binderId: string, from: number, to: number) => void

  importData: (json: string) => Promise<void>
  exportData: () => Promise<string>
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      view: 'home',
      settings: DEFAULT_SETTINGS,
      cards: [],
      valueHistory: [],
      fx: { rates: FALLBACK_RATES, updatedAt: 0, live: false },
      refreshFx: async (force) => {
        if (!force && Date.now() - get().fx.updatedAt < 6 * 3_600_000) return
        const fx = await fetchRates()
        if (fx) set({ fx })
      },
      decks: [],
      binders: [],
      refreshing: false,
      lastRefresh: 0,
      refreshErrors: 0,
      detailId: null,

      setView: (view) => set({ view }),
      openDetail: (detailId) => set({ detailId }),
      updateSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      resetSettings: () =>
        set((s) => ({
          settings: {
            ...DEFAULT_SETTINGS,
            ebayClientId: s.settings.ebayClientId,
            ebayClientSecret: s.settings.ebayClientSecret,
            ebayMarketplace: s.settings.ebayMarketplace,
          },
        })),

      addFromCatalog: (c, o) => {
        const v = c.variants.find((x) => x.key === o.variant) ?? c.variants[0]
        const snap = priceFor(c, v?.key)
        // merge with an identical existing entry instead of duplicating
        const existing = get().cards.find(
          (x) =>
            x.source === c.source &&
            x.sourceId === c.sourceId &&
            x.variant === v?.key &&
            x.condition === o.condition &&
            (x.grade ?? '') === (o.grade ?? ''),
        )
        if (existing) {
          set((s) => ({
            cards: s.cards.map((x) =>
              x.id === existing.id
                ? withSnapshot(
                    { ...x, quantity: x.quantity + o.quantity, deckIds: Array.from(new Set([...x.deckIds, ...o.deckIds])) },
                    snap,
                  )
                : x,
            ),
          }))
          return existing.id
        }
        const id = uid()
        const card: CollectionCard = withSnapshot(
          {
            id,
            source: c.source,
            sourceId: c.sourceId,
            name: c.name,
            brand: c.brand,
            setName: v?.setName ?? c.setName,
            setCode: v?.setCode ?? c.setCode,
            number: c.number,
            rarity: v?.rarity ?? c.rarity,
            imageSmall: c.imageSmall,
            imageLarge: c.imageLarge,
            imageBack: c.imageBack,
            cardBackUrl: c.cardBackUrl,
            variant: v?.key,
            variantLabel: v?.label,
            variants: c.variants,
            quantity: o.quantity,
            condition: o.condition,
            grade: o.grade || undefined,
            purchasePrice: o.purchasePrice,
            priceCurrency: o.purchasePrice != null ? displayCurrency() : undefined,
            notes: o.notes,
            deckIds: o.deckIds,
            addedAt: Date.now(),
            price: null,
            history: [],
            links: c.links,
          },
          snap,
        )
        set((s) => ({ cards: [card, ...s.cards] }))
        return id
      },

      addCustom: (c) => {
        const id = uid()
        const now = Date.now()
        const usd = c.manualPrice != null ? toUSD(c.manualPrice, c.priceCurrency ?? 'USD') : null
        const price: PriceSnapshot | null = usd != null ? { market: usd, sources: [], updatedAt: now } : null
        const card: CollectionCard = {
          ...c,
          id,
          addedAt: now,
          price,
          history: usd != null ? [{ t: now, v: usd }] : [],
        }
        set((s) => ({ cards: [card, ...s.cards] }))
        return id
      },

      updateCard: (id, p) =>
        set((s) => ({
          cards: s.cards.map((c) => {
            if (c.id !== id) return c
            const next = { ...c, ...p }
            if (c.source === 'custom' && 'manualPrice' in p) {
              const snap: PriceSnapshot = { market: next.manualPrice != null ? toUSD(next.manualPrice, next.priceCurrency ?? 'USD') : null, sources: [], updatedAt: Date.now() }
              return withSnapshot(next, snap)
            }
            return next
          }),
        })),

      removeCard: (id) => {
        for (const p of get().cards.find((c) => c.id === id)?.photos ?? []) deletePhoto(p.id).catch(() => undefined)
        set((s) => ({
          cards: s.cards.filter((c) => c.id !== id),
          binders: s.binders.map((b) => ({
            ...b,
            slots: Object.fromEntries(Object.entries(b.slots).filter(([, v]) => v !== id)),
          })),
          detailId: s.detailId === id ? null : s.detailId,
        }))
      },

      addPhotos: async (cardId, dataUrls, side) => {
        const ids: string[] = []
        for (const d of dataUrls) ids.push(await savePhoto(d))
        const now = Date.now()
        set((s) => ({
          cards: s.cards.map((c) =>
            c.id === cardId ? { ...c, photos: [...(c.photos ?? []), ...ids.map((id, i) => ({ id, side, addedAt: now + i }))] } : c,
          ),
        }))
        return ids
      },
      removePhoto: async (cardId, photoId) => {
        set((s) => ({
          cards: s.cards.map((c) => (c.id === cardId ? { ...c, photos: (c.photos ?? []).filter((p) => p.id !== photoId) } : c)),
        }))
        await deletePhoto(photoId)
      },
      setPhotoSide: (cardId, photoId, side) =>
        set((s) => ({
          cards: s.cards.map((c) =>
            c.id === cardId ? { ...c, photos: (c.photos ?? []).map((p) => (p.id === photoId ? { ...p, side } : p)) } : c,
          ),
        })),

      setPrice: (id, snap) => set((s) => ({ cards: s.cards.map((c) => (c.id === id ? withSnapshot(c, snap) : c)) })),

      refreshPrices: async (ids) => {
        if (get().refreshing) return
        set({ refreshing: true })
        get().refreshFx()
        let errors = 0
        const targets = get().cards.filter((c) => c.source !== 'custom' && c.sourceId && (!ids || ids.includes(c.id)))
        // one request per unique remote card
        const groups = new Map<string, CollectionCard[]>()
        for (const c of targets) {
          const k = `${c.source}:${c.sourceId}`
          groups.set(k, [...(groups.get(k) ?? []), c])
        }
        await Promise.all(
          Array.from(groups.values()).map(async (group) => {
            const first = group[0]
            try {
              const fresh = await fetchCard(first.source as CatalogCard['source'], first.sourceId!)
              for (const c of group) {
                const snap = priceFor(fresh, c.variant)
                set((s) => ({
                  cards: s.cards.map((x) =>
                    x.id === c.id
                      ? withSnapshot(
                          {
                            ...x,
                            imageSmall: fresh.imageSmall || x.imageSmall,
                            imageLarge: fresh.imageLarge || x.imageLarge,
                            imageBack: fresh.imageBack ?? x.imageBack,
                            cardBackUrl: fresh.cardBackUrl ?? x.cardBackUrl,
                            variants: fresh.variants,
                          },
                          // preserve eBay figures fetched separately
                          { ...snap, sources: [...snap.sources, ...(x.price?.sources.filter((p) => p.label.startsWith('eBay listings') || p.label === 'eBay lowest listing') ?? [])] },
                        )
                      : x,
                  ),
                }))
              }
            } catch {
              errors++
            }
          }),
        )
        set({ refreshing: false, lastRefresh: Date.now(), refreshErrors: errors })
      },

      changeVariant: async (id, variant) => {
        const c = get().cards.find((x) => x.id === id)
        if (!c || c.source === 'custom' || !c.sourceId) return
        const fresh = await fetchCard(c.source, c.sourceId)
        const v = fresh.variants.find((x) => x.key === variant)
        if (!v) throw new Error('That finish is no longer listed for this card')
        const snap = priceFor(fresh, v.key)
        set((s) => ({
          cards: s.cards.map((x) =>
            x.id !== id
              ? x
              : withSnapshot(
                  {
                    ...x,
                    variant: v.key,
                    variantLabel: v.label,
                    variants: fresh.variants,
                    setName: v.setName ?? fresh.setName,
                    setCode: v.setCode ?? fresh.setCode,
                    rarity: v.rarity ?? fresh.rarity,
                    cardBackUrl: fresh.cardBackUrl ?? x.cardBackUrl,
                    // a different finish has a different price: start its history afresh
                    history: [],
                    price: null,
                  },
                  { ...snap, sources: snap.sources },
                ),
          ),
        }))
      },

      ensureCatalogInfo: async (id) => {
        const c = get().cards.find((x) => x.id === id)
        if (!c || c.source === 'custom' || !c.sourceId || c.variants) return
        const fresh = await fetchCard(c.source, c.sourceId)
        set((s) => ({
          cards: s.cards.map((x) =>
            x.id === id
              ? { ...x, variants: fresh.variants, cardBackUrl: fresh.cardBackUrl ?? x.cardBackUrl, imageBack: x.imageBack ?? fresh.imageBack }
              : x,
          ),
        }))
      },

      addDeck: (name, color, brand) => {
        const id = uid()
        set((s) => ({ decks: [...s.decks, { id, name: name.trim() || 'Untitled deck', color, brand, createdAt: Date.now() }] }))
        return id
      },
      renameDeck: (id, name, color) =>
        set((s) => ({ decks: s.decks.map((d) => (d.id === id ? { ...d, name, color: color ?? d.color } : d)) })),
      removeDeck: (id) =>
        set((s) => ({
          decks: s.decks.filter((d) => d.id !== id),
          cards: s.cards.map((c) => (c.deckIds.includes(id) ? { ...c, deckIds: c.deckIds.filter((x) => x !== id) } : c)),
        })),
      toggleDeck: (cardId, deckId) =>
        set((s) => ({
          cards: s.cards.map((c) =>
            c.id !== cardId
              ? c
              : { ...c, deckIds: c.deckIds.includes(deckId) ? c.deckIds.filter((d) => d !== deckId) : [...c.deckIds, deckId] },
          ),
        })),

      addBinder: (name, color, rows, cols) => {
        const id = uid()
        set((s) => ({
          binders: [
            ...s.binders,
            { id, name: name.trim() || 'My Binder', color, rows, cols, pageCount: 10, slots: {}, createdAt: Date.now() },
          ],
        }))
        return id
      },
      updateBinder: (id, p) => set((s) => ({ binders: s.binders.map((b) => (b.id === id ? { ...b, ...p } : b)) })),
      removeBinder: (id) => set((s) => ({ binders: s.binders.filter((b) => b.id !== id) })),
      placeInBinder: (binderId, slot, cardId) =>
        set((s) => ({
          binders: s.binders.map((b) => {
            if (b.id !== binderId) return b
            const slots = { ...b.slots }
            if (cardId) slots[slot] = cardId
            else delete slots[slot]
            return { ...b, slots }
          }),
        })),
      moveInBinder: (binderId, from, to) =>
        set((s) => ({
          binders: s.binders.map((b) => {
            if (b.id !== binderId || from === to) return b
            const slots = { ...b.slots }
            const a = slots[from]
            const c = slots[to]
            if (a) slots[to] = a
            else delete slots[to]
            if (c) slots[from] = c
            else delete slots[from]
            return { ...b, slots }
          }),
        })),

      exportData: async () => {
        const { cards, decks, binders, settings, valueHistory } = get()
        const safeSettings = { ...settings, ebayClientId: '', ebayClientSecret: '' }
        const photos: Record<string, string> = {}
        for (const c of cards) for (const p of c.photos ?? []) {
          const d = await loadPhoto(p.id)
          if (d) photos[p.id] = d
        }
        return JSON.stringify({ app: 'CoreCard', version: 2, exportedAt: new Date().toISOString(), cards, decks, binders, valueHistory, photos, settings: safeSettings })
      },
      importData: async (json) => {
        const d = JSON.parse(json)
        if (d?.app !== 'CoreCard' || !Array.isArray(d.cards)) throw new Error('That file is not a CoreCard backup')
        if (d.photos && typeof d.photos === 'object') {
          for (const [id, url] of Object.entries(d.photos)) if (typeof url === 'string') await putPhoto(id, url)
        }
        set((s) => ({
          cards: d.cards,
          decks: Array.isArray(d.decks) ? d.decks : [],
          binders: Array.isArray(d.binders) ? d.binders : [],
          valueHistory: Array.isArray(d.valueHistory) ? d.valueHistory : [],
          settings: {
            ...DEFAULT_SETTINGS,
            ...(d.settings ?? {}),
            ebayClientId: s.settings.ebayClientId,
            ebayClientSecret: s.settings.ebayClientSecret,
          },
        }))
      },
    }),
    {
      name: 'corecard-v1',
      version: 2,
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<State>
        // v2: GBP became the default display currency
        if (version < 2 && p.settings) {
          if (!p.settings.currency || p.settings.currency === 'USD') p.settings = { ...p.settings, currency: 'GBP' }
          if (!p.settings.ebayMarketplace || p.settings.ebayMarketplace === 'EBAY_US') p.settings = { ...p.settings, ebayMarketplace: 'EBAY_GB' }
        }
        return p as State
      },
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({
        settings: s.settings,
        cards: s.cards,
        valueHistory: s.valueHistory,
        fx: s.fx,
        decks: s.decks,
        binders: s.binders,
        lastRefresh: s.lastRefresh,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) } }
      },
      onRehydrateStorage: () => () => {
        useStore.setState({ hydrated: true })
        useStore.getState().refreshFx()
      },
    },
  ),
)

/** the user's own value for a card, in USD */
export const manualUSD = (c: CollectionCard) => (c.manualPrice != null ? toUSD(c.manualPrice, c.priceCurrency ?? 'USD') : null)
/** what the user paid per copy, in USD */
export const purchaseUSD = (c: CollectionCard) => (c.purchasePrice != null ? toUSD(c.purchasePrice, c.priceCurrency ?? 'USD') : null)
export const unitValue = (c: CollectionCard) => manualUSD(c) ?? c.price?.market ?? null
export const cardValue = (c: CollectionCard) => (unitValue(c) ?? 0) * c.quantity

/** Change between the latest and an earlier price point (percent). */
export function priceChange(c: CollectionCard): number | null {
  const h = c.history
  if (h.length < 2) return null
  const last = h[h.length - 1].v
  const prev = h[h.length - 2].v
  if (!prev) return null
  return ((last - prev) / prev) * 100
}

export const totalValue = (cards: CollectionCard[]) => cards.reduce((sum, c) => sum + cardValue(c), 0)

/* Record the collection's total value whenever it changes (points < 10 min apart merge). */
const MERGE_MS = 10 * 60_000
let recordTimer: ReturnType<typeof setTimeout> | undefined
useStore.subscribe((s, prev) => {
  if (!s.hydrated || s.cards === prev.cards) return
  clearTimeout(recordTimer)
  recordTimer = setTimeout(() => {
    const st = useStore.getState()
    const v = Math.round(totalValue(st.cards) * 100) / 100
    const h = st.valueHistory
    const last = h[h.length - 1]
    const now = Date.now()
    if (last && last.v === v) return
    const next = last && now - last.t < MERGE_MS && h.length > 1 ? [...h.slice(0, -1), { t: now, v }] : [...h, { t: now, v }]
    useStore.setState({ valueHistory: next.slice(-3000) })
  }, 800)
})

/* keep the formatter's currency + rates in step with the store */
{
  const sync = (st: { settings: Settings; fx: FxState }) => setFx(st.settings.currency || 'GBP', st.fx.rates)
  sync(useStore.getState())
  useStore.subscribe((s, prev) => {
    if (s.settings.currency !== prev.settings.currency || s.fx !== prev.fx) sync(s)
  })
}
