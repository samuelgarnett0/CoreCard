import type { CollectionCard, PricePoint } from '../types'
import { timeAgo } from './util'

/** Value change of the whole collection over a look-back window, from the recorded history. */
export function valueChange(history: PricePoint[], current: number, windowMs = 86_400_000) {
  if (!history.length) return null
  const cutoff = Date.now() - windowMs
  // the last point at/before the cutoff, else the oldest point we have
  let ref = history[0]
  for (const p of history) {
    if (p.t <= cutoff) ref = p
    else break
  }
  if (Date.now() - ref.t < 60_000) return null
  const delta = current - ref.v
  const pct = ref.v > 0 ? (delta / ref.v) * 100 : null
  const label = ref.t <= cutoff ? (windowMs === 86_400_000 ? '24h' : '') : `since ${timeAgo(ref.t)}`
  return { delta, pct, label, from: ref }
}

/** Change of one card since it entered the collection (first history point). */
export function sinceAdded(c: CollectionCard): number | null {
  const h = c.history
  if (h.length < 2 || !h[0].v) return null
  return ((h[h.length - 1].v - h[0].v) / h[0].v) * 100
}
