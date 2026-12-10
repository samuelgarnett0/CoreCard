import type { Source } from '../types'

const asset = (p: string) => `${import.meta.env.BASE_URL}${p}`

/** Standard backs bundled with the app (sourced from Scryfall, Yugipedia and Wikipedia). */
const BUNDLED: Record<string, string> = {
  mtg: asset('backs/mtg.webp'),
  yugioh: asset('backs/yugioh.webp'),
  lorcana: asset('backs/lorcana.webp'),
}

/** Pokémon's back isn't bundled; it's loaded from Bulbagarden's archive when reachable. */
const REMOTE: Record<string, string> = {
  pokemon: 'https://archives.bulbagarden.net/media/upload/1/17/Cardback.jpg',
}

const BRAND_TO_GAME: Record<string, string> = {
  'Pokémon': 'pokemon',
  'Magic: The Gathering': 'mtg',
  'Yu-Gi-Oh!': 'yugioh',
  'Disney Lorcana': 'lorcana',
}

export const scryfallBackUrl = (id: string) => `https://backs.scryfall.io/large/${id[0]}/${id[1]}/${id}.jpg`

/**
 * Back images to try in order. The 3D card falls through on load errors and,
 * if every candidate fails, draws CoreCard's generated back.
 */
export function backCandidates(c: { source: Source; brand: string; imageBack?: string; cardBackUrl?: string }): string[] {
  const game = c.source !== 'custom' ? c.source : BRAND_TO_GAME[c.brand]
  const list = [c.imageBack, c.cardBackUrl]
  if (game) list.push(BUNDLED[game], REMOTE[game])
  return list.filter((x): x is string => Boolean(x))
}
