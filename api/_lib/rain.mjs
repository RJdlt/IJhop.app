/**
 * Regendata van Buienradar (gratis, met bronvermelding): per coordinaat de
 * neerslag voor de komende twee uur, per vijf minuten, als tekst met regels
 * "waarde|HH:MM". De waarde loopt van 0 (droog) tot 255; mm/u is
 * 10^((waarde - 109) / 32). Bron en voorwaarden:
 * https://www.buienradar.nl/overbuienradar/gratis-weerdata
 */

/** Grof kader om Nederland; daarbuiten heeft de bron niets en vragen we niet. */
export const NL_BOUNDS = { latMin: 50.5, latMax: 53.8, lonMin: 3.0, lonMax: 7.4 }

/** Twee decimalen is ruim een kilometer, ongeveer de korrel van de radar.
 *  Zo delen steigers dichtbij elkaar één cachesleutel. */
export function roundCoord(n) {
  return Math.round(n * 100) / 100
}

/** Leest en controleert lat/lon uit een query. Geeft null bij rommel of buiten NL. */
export function parseCoords(query) {
  const lat = Number(query?.lat)
  const lon = Number(query?.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const b = NL_BOUNDS
  if (lat < b.latMin || lat > b.latMax || lon < b.lonMin || lon > b.lonMax) return null
  return { lat: roundCoord(lat), lon: roundCoord(lon) }
}

/** Buienradar-waarde naar millimeter per uur, afgerond op twee decimalen. */
export function valueToMmh(value) {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(10 ** ((value - 109) / 32) * 100) / 100
}

/**
 * Tekst naar punten `{ m, mmh }`. `m` is de minuut van de dag (Amsterdamse
 * klok) en loopt door voorbij 1440 als de reeks over middernacht gaat, net als
 * in de dienstregeling. Regels die we niet begrijpen vallen weg.
 */
export function parseRaintext(text) {
  const points = []
  let dayOffset = 0
  let prev = -1
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const hit = /^\s*(\d{1,3})\|(\d{1,2}):(\d{2})\s*$/.exec(line)
    if (!hit) continue
    const value = Number(hit[1])
    const minuteOfDay = Number(hit[2]) * 60 + Number(hit[3])
    if (value > 255 || minuteOfDay >= 1440) continue
    if (prev >= 0 && minuteOfDay < prev) dayOffset += 1440
    prev = minuteOfDay
    points.push({ m: minuteOfDay + dayOffset, mmh: valueToMmh(value) })
  }
  return points
}
