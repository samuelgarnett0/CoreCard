import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { displayCurrency, toDisplay } from './fx'

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)

const formatters = new Map<string, Intl.NumberFormat>()
function fmtFor(cur: string, compact = false) {
  const k = `${cur}|${compact}`
  let f = formatters.get(k)
  if (!f) {
    const opts: Intl.NumberFormatOptions = compact
      ? { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 1 }
      : { style: 'currency', currency: cur }
    try {
      f = new Intl.NumberFormat(undefined, opts)
    } catch {
      f = new Intl.NumberFormat(undefined, { ...opts, currency: 'USD' })
    }
    formatters.set(k, f)
  }
  return f
}

/**
 * Format a price. Without `cur` the value is a USD amount (how CoreCard stores market prices)
 * and is shown converted to the user's display currency. With `cur` it is shown as-is in
 * that currency (e.g. a Cardmarket price in EUR).
 */
export const money = (v: number | null | undefined, cur?: string) => {
  if (v == null || !Number.isFinite(v)) return '—'
  if (cur) return fmtFor(cur).format(v)
  return fmtFor(displayCurrency()).format(toDisplay(v))
}
/** Short display-currency label for chart axes, e.g. "£1.2K". Takes USD. */
export const moneyCompact = (usd: number) => {
  const v = toDisplay(usd)
  return Math.abs(v) >= 1000 ? fmtFor(displayCurrency(), true).format(v) : fmtFor(displayCurrency()).format(v).replace(/\.00$/, '')
}
/** Format an amount that is already in the display currency. */
export const moneyDisplay = (v: number) => fmtFor(displayCurrency()).format(v)

export const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`

export function timeAgo(t: number) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

export async function openExternal(url: string) {
  if (Capacitor.isNativePlatform()) await Browser.open({ url })
  else window.open(url, '_blank', 'noopener,noreferrer')
}

export function tap(style: 'light' | 'medium' | 'heavy' = 'light') {
  if (!Capacitor.isNativePlatform()) return
  const map = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }
  Haptics.impact({ style: map[style] }).catch(() => undefined)
}

/** Downscale a picked photo to a compact JPEG data URL for local storage. */
export function fileToDataUrl(file: File, max = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read that image'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('That file is not a supported image'))
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) return reject(new Error('Canvas unavailable'))
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.86))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

export const hexToRgb = (hex: string) => {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`
}
