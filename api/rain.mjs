/**
 * Serverless proxy voor de regenverwachting per steiger. Haalt de neerslag-
 * tekst van Buienradar op, rekent hem om en antwoordt met compacte JSON.
 * Edge-cache 5 minuten (de bron ververst ook elke 5 minuten) en de coördinaten
 * zijn afgerond, dus alle bezoekers bij dezelfde steiger delen één aanvraag.
 * Faalt de bron, dan een leeg antwoord met degraded-vlag: de app verzint geen
 * regen en toont dan gewoon niets.
 */
import { parseCoords, parseRaintext } from './_lib/rain.mjs'

const SOURCE = 'https://gpsgadget.buienradar.nl/data/raintext'

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const coords = parseCoords(req.query)
  if (!coords) {
    res.setHeader('Cache-Control', 's-maxage=3600')
    res.status(400).json({ error: 'lat en lon moeten in Nederland liggen' })
    return
  }
  try {
    const r = await fetch(`${SOURCE}?lat=${coords.lat}&lon=${coords.lon}`, {
      signal: AbortSignal.timeout(6_000),
    })
    if (!r.ok) throw new Error(`upstream ${r.status}`)
    const points = parseRaintext(await r.text())
    if (points.length === 0) throw new Error('lege reeks')
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=300')
    res.status(200).json({ updated: new Date().toISOString(), points })
  } catch (e) {
    res.setHeader('Cache-Control', 's-maxage=60')
    res.status(200).json({
      updated: new Date().toISOString(),
      points: [],
      degraded: true,
      error: e instanceof Error ? e.message : String(e),
    })
  }
}
