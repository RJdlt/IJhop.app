/**
 * Regen per steiger. De server (/api/rain, bron Buienradar) geeft de neerslag
 * voor de komende twee uur per vijf minuten; hier maken we daar één zin van:
 * droog, regen over x minuten of regen nu. Faalt de bron, dan krijgt de kaart
 * niets te tonen: geen regenregel is beter dan een verzonnen regenregel.
 */

/** Eén vijfminutenvak: `m` is de minuut van de dag (Amsterdamse klok, kan voorbij 1440 lopen). */
export interface RainPoint {
  m: number
  mmh: number
}

export type RainOutlook =
  | { kind: 'dry' }
  | { kind: 'rain-now'; untilMin: number | null }
  | { kind: 'rain-soon'; inMin: number }

/** Vanaf deze intensiteit noemen we het regen (motregen begint rond 0,1 mm/u). */
export const RAIN_MMH = 0.1
/** Zo ver vooruit kijken we; daarbuiten is het geen reden om anders te plannen. */
export const HORIZON_MIN = 60
const SLOT_MIN = 5

/**
 * Puur: wat zegt de reeks over het komende uur? `nowMinuteOfDay` is de
 * Amsterdamse klok. Vakken die al voorbij zijn tellen niet mee, dus een
 * antwoord dat een paar minuten oud is blijft kloppen. Geeft null als de reeks
 * leeg of verlopen is.
 */
export function summarizeRain(points: RainPoint[], nowMinuteOfDay: number): RainOutlook | null {
  if (points.length === 0) return null
  // De reeks kan over middernacht lopen terwijl de klok al terug op 0 staat.
  const now = points[0].m - nowMinuteOfDay > 720 ? nowMinuteOfDay + 1440 : nowMinuteOfDay
  const upcoming = points.filter((p) => p.m + SLOT_MIN > now)
  if (upcoming.length === 0) return null
  const window = upcoming.filter((p) => p.m - now <= HORIZON_MIN)
  const offset = (p: RainPoint) => Math.max(0, p.m - now)
  const wet = (p: RainPoint) => p.mmh >= RAIN_MMH

  if (wet(window[0])) {
    const dry = window.find((p) => !wet(p))
    return { kind: 'rain-now', untilMin: dry ? offset(dry) : null }
  }
  const nextWet = window.find(wet)
  if (nextWet) return { kind: 'rain-soon', inMin: offset(nextWet) }
  return { kind: 'dry' }
}

interface RainResponse {
  points?: RainPoint[]
  degraded?: boolean
}

const TTL_MS = 5 * 60_000
const cache = new Map<string, { at: number; points: RainPoint[] }>()
const inflight = new Map<string, Promise<RainPoint[] | null>>()

const keyFor = (lat: number, lon: number) => `${lat.toFixed(2)},${lon.toFixed(2)}`

/** Haalt de regenreeks voor een plek op, met vijf minuten geheugen en één aanvraag tegelijk per plek. */
export function fetchRain(lat: number, lon: number): Promise<RainPoint[] | null> {
  const key = keyFor(lat, lon)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.points)
  const running = inflight.get(key)
  if (running) return running

  const p = (async () => {
    try {
      const r = await fetch(`/api/rain?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, {
        signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) return null
      const body = (await r.json()) as RainResponse
      if (body.degraded || !Array.isArray(body.points) || body.points.length === 0) return null
      cache.set(key, { at: Date.now(), points: body.points })
      return body.points
    } catch {
      return null
    } finally {
      inflight.delete(key)
    }
  })()
  inflight.set(key, p)
  return p
}

/** Alleen voor tests. */
export function resetRainCacheForTests(): void {
  cache.clear()
  inflight.clear()
}
