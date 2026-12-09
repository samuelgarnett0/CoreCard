import { GAMES } from './apis'

export const CUSTOM_BRANDS = [
  'Topps', 'Panini', 'Upper Deck', 'Bowman', 'Leaf', 'Fleer', 'Donruss',
  'One Piece', 'Dragon Ball Super', 'Digimon', 'Flesh and Blood', 'Star Wars Unlimited', 'Weiss Schwarz', 'Other',
]

export function brandColor(brand: string): string {
  const g = GAMES.find((x) => x.brand === brand)
  if (g) return g.color
  let h = 0
  for (const ch of brand) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `hsl(${h % 360} 75% 62%)`
}

/** hsl()/hex → hex so it can be concatenated with alpha suffixes */
export function brandHex(brand: string): string {
  const c = brandColor(brand)
  if (c.startsWith('#')) return c
  const m = c.match(/hsl\((\d+) (\d+)% (\d+)%\)/)
  if (!m) return '#7c9cff'
  const h = +m[1] / 360, s = +m[2] / 100, l = +m[3] / 100
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    const a = s * Math.min(l, 1 - l)
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export const isFoil = (variant?: string, label?: string) => /foil|holo|etched/i.test(`${variant ?? ''} ${label ?? ''}`)
