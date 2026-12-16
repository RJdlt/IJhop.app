import { useEffect, useState } from 'react'
import { fetchRain } from '../lib/rain'
import type { RainPoint } from '../lib/rain'

const REFRESH_MS = 5 * 60_000

/** De regenreeks voor een plek, elke vijf minuten ververst. null = (nog) niets bekend. */
export function useRain(lat: number | undefined, lon: number | undefined): RainPoint[] | null {
  const [points, setPoints] = useState<RainPoint[] | null>(null)

  useEffect(() => {
    if (lat === undefined || lon === undefined) return
    let cancelled = false
    const load = () => {
      fetchRain(lat, lon).then((p) => {
        if (!cancelled && p) setPoints(p)
      })
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [lat, lon])

  return points
}
