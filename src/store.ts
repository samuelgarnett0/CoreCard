import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import type { Binder, CatalogCard, CollectionCard, Condition, Deck, PriceSnapshot, Settings } from './types'
import { fetchCard, priceFor } from './lib/apis'
import { uid } from './lib/util'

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
  ebayMarketplace: 'EBAY_US',
  currency: 'USD',
}

export type View = 'home' | 'search' | 'collection' | 'binder' | 'settings'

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

  addDeck: (name: string, color: string, brand?: string) => string
  renameDeck: (id: string, name: string, color?: string) => void
  removeDeck: (id: string) => void
  toggleDeck: (cardId: string, deckId: string) => void

  addBinder: (name: string, color: string, rows: number, cols: number) => string
  updateBinder: (id: string, p: Partial<Omit<Binder, 'id' | 'slots'>>) => void
  removeBinder: (id: string) => void
  placeInBinder: (binderId: string, slot: number, cardId: string | null) => void
  moveInBinder: (binderId: string, from: number, to: number) => void

  importData: (json: string) => void
  exportData: () => string
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      view: 'home',
      settings: DEFAULT_SETTINGS,
      cards: [],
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
            variant: v?.key,
            variantLabel: v?.label,
            quantity: o.quantity,
            condition: o.condition,
            grade: o.grade || undefined,
            purchasePrice: o.purchasePrice,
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
        const price: PriceSnapshot | null =
          c.manualPrice != null ? { market: c.manualPrice, sources: [], updatedAt: now } : null
        const card: CollectionCard = {
          ...c,
          id,
          addedAt: now,
          price,
          history: c.manualPrice != null ? [{ t: now, v: c.manualPrice }] : [],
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
              const snap: PriceSnapshot = { market: p.manualPrice ?? null, sources: [], updatedAt: Date.now() }
              return withSnapshot(next, snap)
            }
            return next
          }),
        })),

      removeCard: (id) =>
        set((s) => ({
          cards: s.cards.filter((c) => c.id !== id),
          binders: s.binders.map((b) => ({
            ...b,
            slots: Object.fromEntries(Object.entries(b.slots).filter(([, v]) => v !== id)),
          })),
          detailId: s.detailId === id ? null : s.detailId,
        })),

      setPrice: (id, snap) => set((s) => ({ cards: s.cards.map((c) => (c.id === id ? withSnapshot(c, snap) : c)) })),

      refreshPrices: async (ids) => {
        if (get().refreshing) return
        set({ refreshing: true })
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
                          { ...x, imageSmall: fresh.imageSmall || x.imageSmall, imageLarge: fresh.imageLarge || x.imageLarge },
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

      exportData: () => {
        const { cards, decks, binders, settings } = get()
        const safeSettings = { ...settings, ebayClientId: '', ebayClientSecret: '' }
        return JSON.stringify({ app: 'CoreCard', version: 1, exportedAt: new Date().toISOString(), cards, decks, binders, settings: safeSettings }, null, 2)
      },
      importData: (json) => {
        const d = JSON.parse(json)
        if (d?.app !== 'CoreCard' || !Array.isArray(d.cards)) throw new Error('That file is not a CoreCard backup')
        set((s) => ({
          cards: d.cards,
          decks: Array.isArray(d.decks) ? d.decks : [],
          binders: Array.isArray(d.binders) ? d.binders : [],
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
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({
        settings: s.settings,
        cards: s.cards,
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
      },
    },
  ),
)

export const cardValue = (c: CollectionCard) => (c.manualPrice ?? c.price?.market ?? 0) * c.quantity
export const unitValue = (c: CollectionCard) => c.manualPrice ?? c.price?.market ?? null

/** Change between the latest and an earlier price point (percent). */
export function priceChange(c: CollectionCard): number | null {
  const h = c.history
  if (h.length < 2) return null
  const last = h[h.length - 1].v
  const prev = h[h.length - 2].v
  if (!prev) return null
  return ((last - prev) / prev) * 100
}
