import type { CollectionCard } from '../types'
import { useStore } from '../store'

export const CUSTOM_BRANDS = [
  'Topps', 'Panini', 'Upper Deck', 'Bowman', 'Leaf', 'Fleer', 'Donruss',
  'One Piece', 'Dragon Ball Super', 'Digimon', 'Flesh and Blood', 'Star Wars Unlimited', 'Weiss Schwarz', 'Other',
]

/*
 * One fixed colour per brand, from a palette validated for colour-blind separation on the
 * app's dark surface (dataviz reference palette, dark steps). Colour follows the brand
 * everywhere and never its rank. The four games own fixed slots; other brands take the
 * remaining slots in the order they were first added; any beyond that share "Other" grey.
 */
const FIXED: Record<string, string> = {
  'Disney Lorcana': '#338ced',
  'Magic: The Gathering': '#e76624',
  'Pokémon': '#d28e05',
  'Yu-Gi-Oh!': '#9887ef',
}
const FREE = ['#00a888', '#e24d8b', '#0aac23', '#eb6263']
export const OTHER_COLOR = '#8b90a8'

let memoCards: CollectionCard[] | null = null
let memoOrder: string[] = []
function customOrder(): string[] {
  const cards = useStore.getState().cards
  if (cards !== memoCards) {
    memoCards = cards
    const first = new Map<string, number>()
    for (const c of cards) if (!FIXED[c.brand]) first.set(c.brand, Math.min(first.get(c.brand) ?? Infinity, c.addedAt))
    memoOrder = Array.from(first.entries()).sort((a, b) => a[1] - b[1]).map(([b]) => b)
  }
  return memoOrder
}

export function brandHex(brand: string): string {
  return FIXED[brand] ?? FREE[customOrder().indexOf(brand)] ?? OTHER_COLOR
}
export const brandColor = brandHex

export const isFoil = (variant?: string, label?: string) => /foil|holo|etched/i.test(`${variant ?? ''} ${label ?? ''}`)
