import type { Source } from '../types'

export type Finish = 'normal' | 'holo' | 'reverse' | 'etched' | 'gold' | 'secret' | 'galaxy' | 'gloss'

export const FINISHES: { id: Finish; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'holo', label: 'Holo / foil' },
  { id: 'reverse', label: 'Reverse holo' },
  { id: 'etched', label: 'Etched' },
  { id: 'gold', label: 'Gold' },
  { id: 'secret', label: 'Prismatic / refractor' },
  { id: 'galaxy', label: 'Galaxy / starlight' },
  { id: 'gloss', label: 'Glossy' },
]

/** Work out how a printing looks from its variant key/label and rarity. */
export function finishFor(source: Source, variant?: string, variantLabel?: string, rarity?: string): Finish {
  const v = `${variant ?? ''} ${variantLabel ?? ''}`.toLowerCase()
  const r = (rarity ?? '').toLowerCase()
  switch (source) {
    case 'pokemon':
      if (v.includes('reverse')) return 'reverse'
      if (/rainbow|hyper|secret/.test(r)) return 'secret'
      if (/gold/.test(r)) return 'gold'
      if (/illustration|special|shiny/.test(r) && v.includes('holo')) return 'galaxy'
      if (v.includes('holo')) return 'holo'
      return 'normal'
    case 'mtg':
      if (v.includes('etched')) return 'etched'
      if (v.includes('glossy')) return 'gloss'
      if (v.includes('foil')) return /mythic/.test(r) ? 'secret' : 'holo'
      return 'normal'
    case 'yugioh': {
      const t = `${r} ${v}`
      if (/starlight|ghost|collector|quarter century|platinum secret/.test(t)) return 'galaxy'
      if (/secret|prismatic/.test(t)) return 'secret'
      if (/ultimate/.test(t)) return 'etched'
      if (/gold|premium/.test(t)) return 'gold'
      if (/ultra/.test(t)) return 'gold'
      if (/super|parallel|mosaic|shatterfoil|starfoil/.test(t)) return 'holo'
      return 'normal'
    }
    case 'lorcana':
      if (/enchanted|iconic|epic/.test(r) && v.includes('foil')) return 'galaxy'
      if (v.includes('foil')) return 'holo'
      return 'normal'
    default:
      if (/refractor|prizm|prism|rainbow/.test(`${r} ${v}`)) return 'secret'
      if (/gold/.test(`${r} ${v}`)) return 'gold'
      if (/holo|foil|chrome/.test(`${r} ${v}`)) return 'holo'
      return 'normal'
  }
}
