import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchRain, resetRainCacheForTests, summarizeRain } from './rain'
import type { RainPoint } from './rain'

/** Reeks vanaf `start` (minuut van de dag), elk vak 5 minuten, met mm/u per vak. */
const reeks = (start: number, waarden: number[]): RainPoint[] =>
  waarden.map((mmh, i) => ({ m: start + i * 5, mmh }))

afterEach(() => {
  vi.unstubAllGlobals()
  resetRainCacheForTests()
})

describe('summarizeRain', () => {
  it('zegt droog als er niets valt in het komende uur', () => {
    expect(summarizeRain(reeks(720, Array(24).fill(0)), 722)).toEqual({ kind: 'dry' })
  })

  it('zegt regen over x minuten als het straks begint', () => {
    const p = reeks(720, [0, 0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(summarizeRain(p, 720)).toEqual({ kind: 'rain-soon', inMin: 15 })
  })

  it('zegt regen nu en wanneer het droog wordt', () => {
    const p = reeks(720, [1, 1, 0.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    // Droog vanaf het vak van 12:15, dus 14 minuten na 12:01.
    expect(summarizeRain(p, 721)).toEqual({ kind: 'rain-now', untilMin: 14 })
  })

  it('zegt regen nu zonder einde als het het hele uur doorgaat', () => {
    expect(summarizeRain(reeks(720, Array(24).fill(2)), 720)).toEqual({ kind: 'rain-now', untilMin: null })
  })

  it('negeert motregen onder de drempel', () => {
    expect(summarizeRain(reeks(720, Array(24).fill(0.05)), 720)).toEqual({ kind: 'dry' })
  })

  it('negeert regen na het uur', () => {
    const p = reeks(720, [...Array(16).fill(0), 3, 3])
    expect(summarizeRain(p, 720)).toEqual({ kind: 'dry' })
  })

  it('slaat vakken over die al voorbij zijn, ook bij een oud antwoord', () => {
    // Het antwoord is van 12:00 maar het is al 12:12: de bui van 12:05 is voorbij.
    const p = reeks(720, [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(summarizeRain(p, 732)).toEqual({ kind: 'dry' })
  })

  it('geeft null bij een lege of verlopen reeks', () => {
    expect(summarizeRain([], 720)).toBeNull()
    expect(summarizeRain(reeks(720, [0, 0, 0]), 800)).toBeNull()
  })

  it('werkt over middernacht, ook als de klok al op 0 staat', () => {
    const p = reeks(1435, [0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0]) // 23:55 ... 00:55
    expect(summarizeRain(p, 1436)).toEqual({ kind: 'rain-soon', inMin: 9 })
    expect(summarizeRain(p, 2)).toEqual({ kind: 'rain-soon', inMin: 3 })
    expect(summarizeRain(p, 7)).toEqual({ kind: 'rain-now', untilMin: 8 })
  })
})

describe('fetchRain', () => {
  it('haalt op, onthoudt het en vraagt niet dubbel', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ points: reeks(720, [0, 0]) }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const [a, b] = await Promise.all([fetchRain(52.381, 4.899), fetchRain(52.384, 4.9)])
    expect(a).toEqual(b)
    await fetchRain(52.38, 4.9)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/rain?lat=52.38&lon=4.90')
  })

  it('geeft null als de server degraded meldt of faalt', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ points: [], degraded: true }) }))
    expect(await fetchRain(52.38, 4.9)).toBeNull()
    resetRainCacheForTests()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await fetchRain(52.38, 4.9)).toBeNull()
  })
})
