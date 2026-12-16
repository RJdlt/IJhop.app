/**
 * Ophalen van het OVapi alerts-feed, bestand tegen rate limits.
 *
 * OVapi antwoordt op Vercel regelmatig met 429 (gedeelde uitgaande IP's, en
 * een korte limiet per IP). Eerder werd elke 429 een leeg antwoord dat de edge
 * nog een minuut vasthield: de storingsbanner viel dan stil weg. Nu:
 *
 *  - Niet vaker dan eens per minIntervalMs naar de bron (per warme instance).
 *  - Gelijktijdige aanvragen delen een fetch.
 *  - Na een 429 wachten we (Retry-After of 30 s) voordat we opnieuw proberen.
 *  - Faalt de bron, dan het laatste goede antwoord tot maxStaleMs oud. Alleen
 *    zonder bruikbare kopie volgt een fout (en dus geen banner).
 *
 * Plain ESM-JavaScript, zie storingen.mjs voor de reden.
 */

export const FEED_URL = 'https://gtfs.ovapi.nl/nl/alerts.pb'

const DEFAULT_BLOCK_MS = 30_000
const MAX_BLOCK_MS = 5 * 60_000

/** Retry-After in seconden of als datum; anders de standaard. Begrensd. */
export function retryAfterMs(header, nowMs) {
  if (!header) return DEFAULT_BLOCK_MS
  const secs = Number(header)
  let ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(header) - nowMs
  if (!Number.isFinite(ms) || ms <= 0) ms = DEFAULT_BLOCK_MS
  return Math.min(ms, MAX_BLOCK_MS)
}

export function createAlertsFeed({
  url = FEED_URL,
  fetchImpl = (...a) => fetch(...a),
  now = () => Date.now(),
  minIntervalMs = 20_000,
  maxStaleMs = 30 * 60_000,
  timeoutMs = 12_000,
} = {}) {
  let buf = null
  let at = 0
  let blockedUntil = 0
  let inflight = null

  const hasUsable = () => buf !== null && now() - at <= maxStaleMs

  function fallback(err) {
    if (hasUsable()) return { buf, at, stale: true }
    throw err
  }

  async function load() {
    if (now() < blockedUntil) return fallback(new Error('upstream 429 (wachten)'))
    try {
      const r = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) })
      if (r.status === 429) {
        blockedUntil = now() + retryAfterMs(r.headers?.get?.('retry-after'), now())
        throw new Error('upstream 429')
      }
      if (!r.ok) throw new Error(`upstream ${r.status}`)
      buf = new Uint8Array(await r.arrayBuffer())
      at = now()
      return { buf, at, stale: false }
    } catch (e) {
      return fallback(e instanceof Error ? e : new Error(String(e)))
    }
  }

  /** Geeft { buf, at, stale } of gooit als er niets bruikbaars is. */
  return function get() {
    if (buf !== null && now() - at < minIntervalMs) {
      return Promise.resolve({ buf, at, stale: false })
    }
    if (!inflight) {
      inflight = load().finally(() => {
        inflight = null
      })
    }
    return inflight
  }
}
