/** Tiny per-host request queue so we respect public API rate limits. */
const lastHit = new Map<string, number>()
const chains = new Map<string, Promise<unknown>>()

const MIN_GAP: Record<string, number> = {
  'api.scryfall.com': 110,
  'api.lorcast.com': 110,
  'db.ygoprodeck.com': 120,
  'api.pokemontcg.io': 160,
}

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function getJSON<T>(url: string, opts: { signal?: AbortSignal; allow?: number[]; retries?: number } = {}): Promise<T> {
  const retries = opts.retries ?? 3
  for (let attempt = 0; ; attempt++) {
    try {
      return await getOnce<T>(url, opts)
    } catch (e) {
      const retryable = e instanceof HttpError && (e.status === 0 || e.status === 429 || e.status >= 500)
      if (!retryable || attempt >= retries || opts.signal?.aborted) throw e
      await wait(500 * 2 ** attempt + Math.random() * 250)
    }
  }
}

async function getOnce<T>(url: string, opts: { signal?: AbortSignal; allow?: number[] }): Promise<T> {
  const host = new URL(url).host
  const gap = MIN_GAP[host] ?? 0
  const prev = chains.get(host) ?? Promise.resolve()
  const run = prev.catch(() => undefined).then(async () => {
    const since = Date.now() - (lastHit.get(host) ?? 0)
    if (since < gap) await wait(gap - since)
    lastHit.set(host, Date.now())
  })
  chains.set(host, run)
  await run
  if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')

  let res: Response
  try {
    res = await fetch(url, { signal: opts.signal, headers: { Accept: 'application/json' } })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new HttpError(0, `Couldn't reach ${host} — check your connection`)
  }
  if (!res.ok && !(opts.allow ?? []).includes(res.status)) {
    if (res.status === 429) throw new HttpError(429, `${host} is rate limiting requests — try again in a moment`)
    if (res.status >= 500) throw new HttpError(res.status, `${host} is having trouble right now (${res.status}) — try again shortly`)
    throw new HttpError(res.status, `${host} responded ${res.status}`)
  }
  return (await res.json()) as T
}
