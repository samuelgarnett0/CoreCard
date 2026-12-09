import { Capacitor, CapacitorHttp } from '@capacitor/core'
import type { CollectionCard, PriceSource, Settings } from '../types'

/** Search text that tends to match how sellers title listings. */
export function ebayQuery(c: Pick<CollectionCard, 'name' | 'setName' | 'number' | 'setCode' | 'source' | 'grade'>) {
  const parts = [c.name]
  if (c.source === 'yugioh' && c.setCode) parts.push(c.setCode)
  else if (c.number) parts.push(c.number)
  if (c.source !== 'yugioh' && c.setName) parts.push(c.setName)
  if (c.grade) parts.push(c.grade)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

const EBAY_DOMAINS: Record<string, string> = {
  EBAY_US: 'www.ebay.com',
  EBAY_GB: 'www.ebay.co.uk',
  EBAY_CA: 'www.ebay.ca',
  EBAY_AU: 'www.ebay.com.au',
  EBAY_DE: 'www.ebay.de',
}
const ebayHost = (m?: string) => EBAY_DOMAINS[m ?? 'EBAY_US'] ?? EBAY_DOMAINS.EBAY_US

/** Completed + sold listings, newest first. */
export const ebaySoldUrl = (q: string, marketplace?: string) =>
  `https://${ebayHost(marketplace)}/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1&_sop=13`

export const ebayLiveUrl = (q: string, marketplace?: string) =>
  `https://${ebayHost(marketplace)}/sch/i.html?_nkw=${encodeURIComponent(q)}&_sop=15`

export const tcgplayerSearchUrl = (q: string) =>
  `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(q)}`

export const imageSearchUrl = (q: string) =>
  `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q + ' card')}`

let token: { value: string; exp: number; key: string } | null = null

interface HttpResult { status: number; data: unknown }

async function request(url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; form?: Record<string, string> }): Promise<HttpResult> {
  if (Capacitor.isNativePlatform()) {
    // Native HTTP: not subject to browser CORS, which eBay's API does not allow.
    const r = await CapacitorHttp.request({ url, method: init.method, headers: init.headers, data: init.form })
    let data: unknown = r.data
    if (typeof data === 'string') {
      try { data = JSON.parse(data) } catch { /* leave as text */ }
    }
    return { status: r.status, data }
  }
  const res = await fetch(url, {
    method: init.method,
    headers: init.headers,
    body: init.form ? new URLSearchParams(init.form).toString() : undefined,
  })
  return { status: res.status, data: await res.json().catch(() => null) }
}

async function getToken(s: Settings): Promise<string> {
  const key = s.ebayClientId
  if (token && token.key === key && token.exp > Date.now() + 60_000) return token.value
  const r = await request('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(`${s.ebayClientId}:${s.ebayClientSecret}`)}`,
    },
    form: { grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' },
  })
  const d = r.data as { access_token?: string; expires_in?: number; error_description?: string } | null
  if (r.status !== 200 || !d?.access_token) {
    throw new Error(`eBay sign-in failed (${r.status})${d?.error_description ? `: ${d.error_description}` : ''}`)
  }
  token = { value: d.access_token, exp: Date.now() + (d.expires_in ?? 7200) * 1000, key }
  return token.value
}

export interface EbayListing { title: string; price: number; currency: string; url: string; image?: string; condition?: string }

export function ebayConfigured(s: Settings) {
  return Boolean(s.ebayClientId.trim() && s.ebayClientSecret.trim())
}

/**
 * Current eBay Buy-It-Now listings via the official Browse API.
 * Note: eBay only exposes *sold* data to approved partners (Marketplace Insights API),
 * so this reports live asking prices; sold prices open in eBay via ebaySoldUrl().
 */
export async function ebayListings(s: Settings, q: string): Promise<{ sources: PriceSource[]; listings: EbayListing[] }> {
  if (!ebayConfigured(s)) throw new Error('Add your eBay developer keys in Settings to pull eBay listings.')
  if (!Capacitor.isNativePlatform()) {
    throw new Error('eBay blocks direct browser requests — eBay listing prices work in the Android app.')
  }
  const tok = await getToken(s)
  const params = new URLSearchParams({ q, limit: '50', filter: 'buyingOptions:{FIXED_PRICE}' })
  const r = await request(`https://api.ebay.com/buy/browse/v1/item_summary/search?${params}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${tok}`, 'X-EBAY-C-MARKETPLACE-ID': s.ebayMarketplace || 'EBAY_US' },
  })
  if (r.status !== 200) throw new Error(`eBay search failed (${r.status})`)
  const d = r.data as {
    itemSummaries?: { title: string; price?: { value: string; currency: string }; itemWebUrl: string; image?: { imageUrl: string }; condition?: string }[]
  }
  const listings: EbayListing[] = (d.itemSummaries ?? [])
    .map((i) => ({
      title: i.title,
      price: parseFloat(i.price?.value ?? ''),
      currency: i.price?.currency ?? 'USD',
      url: i.itemWebUrl,
      image: i.image?.imageUrl,
      condition: i.condition,
    }))
    .filter((l) => Number.isFinite(l.price) && l.price > 0)
  // use the marketplace's main currency (USD on eBay US, GBP on eBay UK, …)
  const counts = new Map<string, number>()
  for (const l of listings) counts.set(l.currency, (counts.get(l.currency) ?? 0) + 1)
  const currency = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'USD'
  const same = listings.filter((l) => l.currency === currency)
  const prices = same.map((l) => l.price).sort((a, b) => a - b)
  const sources: PriceSource[] = []
  if (prices.length) {
    const mid = Math.floor(prices.length / 2)
    const median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2
    const url = ebayLiveUrl(q, s.ebayMarketplace)
    sources.push({ label: `eBay listings median (${prices.length})`, value: median, currency, url, kind: 'listing' })
    sources.push({ label: 'eBay lowest listing', value: prices[0], currency, url, kind: 'listing' })
  }
  return { sources, listings: same.slice(0, 12) }
}
