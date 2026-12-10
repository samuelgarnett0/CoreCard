/*
 * Currency handling. Market prices from the card APIs arrive in USD (TCGplayer) or EUR
 * (Cardmarket); CoreCard keeps every market figure and history point in USD internally and
 * converts to the display currency the user picks. Prices the user types themselves
 * (paid / own value) are stored in the currency they were typed in (card.priceCurrency).
 *
 * Rates: live European Central Bank reference rates (frankfurter.dev, no key needed),
 * cached on the device, with approximate built-in rates as an offline fallback.
 */

export const CURRENCIES: { code: string; label: string }[] = [
  { code: 'GBP', label: 'British pound' },
  { code: 'USD', label: 'US dollar' },
  { code: 'EUR', label: 'Euro' },
  { code: 'CAD', label: 'Canadian dollar' },
  { code: 'AUD', label: 'Australian dollar' },
  { code: 'NZD', label: 'New Zealand dollar' },
  { code: 'JPY', label: 'Japanese yen' },
  { code: 'CHF', label: 'Swiss franc' },
  { code: 'SEK', label: 'Swedish krona' },
  { code: 'NOK', label: 'Norwegian krone' },
  { code: 'DKK', label: 'Danish krone' },
  { code: 'PLN', label: 'Polish złoty' },
  { code: 'SGD', label: 'Singapore dollar' },
  { code: 'HKD', label: 'Hong Kong dollar' },
  { code: 'KRW', label: 'South Korean won' },
  { code: 'INR', label: 'Indian rupee' },
  { code: 'MXN', label: 'Mexican peso' },
  { code: 'BRL', label: 'Brazilian real' },
  { code: 'ZAR', label: 'South African rand' },
]

/** Units per 1 USD (ECB reference, Dec 2026), used only until live rates have been fetched once. */
export const FALLBACK_RATES: Record<string, number> = {
  USD: 1, GBP: 0.768, EUR: 0.921, CAD: 1.43, AUD: 1.52, NZD: 1.85, JPY: 161, CHF: 0.859, SEK: 10.39, NOK: 9.81,
  DKK: 6.89, PLN: 4.11, SGD: 1.29, HKD: 7.83, KRW: 1322, INR: 92.8, MXN: 19.8, BRL: 5.71, ZAR: 17.4,
}

export interface FxState {
  /** units of each currency per 1 USD */
  rates: Record<string, number>
  updatedAt: number
  live: boolean
}

let display = 'GBP'
let rates: Record<string, number> = FALLBACK_RATES

export function setFx(currency: string, r: Record<string, number>) {
  display = currency
  rates = { ...FALLBACK_RATES, ...r, USD: 1 }
}
export const displayCurrency = () => display

/** Convert between any two supported currencies (unknown codes pass through unchanged). */
export function convert(v: number, from: string, to: string): number {
  if (from === to) return v
  const a = rates[from], b = rates[to]
  if (!a || !b) return v
  return (v / a) * b
}
export const toDisplay = (usd: number) => convert(usd, 'USD', display)
export const toUSD = (v: number, from: string) => convert(v, from, 'USD')

export async function fetchRates(): Promise<FxState | null> {
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 10_000)
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD', { signal: ctl.signal })
    clearTimeout(t)
    if (!res.ok) return null
    const d = (await res.json()) as { rates?: Record<string, number> }
    if (!d.rates || typeof d.rates.GBP !== 'number') return null
    return { rates: { ...d.rates, USD: 1 }, updatedAt: Date.now(), live: true }
  } catch {
    return null
  }
}

/** Currency symbol for compact labels, e.g. "£". */
export function currencySymbol(code = display): string {
  try {
    const p = new Intl.NumberFormat(undefined, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0)
    return p.find((x) => x.type === 'currency')?.value ?? code
  } catch {
    return code
  }
}
