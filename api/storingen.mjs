/**
 * Serverless proxy voor GVB-veerstoringen. Haalt het landelijke GTFS-Realtime
 * alerts-feed (NDOV/OVapi) op, filtert op onze veersteigers en antwoordt met
 * compacte JSON. Edge-cache 120 s. Faalt of beperkt de bron (429), dan het
 * laatste goede antwoord (stale-vlag, max 30 min oud); pas zonder kopie een
 * leeg antwoord met degraded-vlag: de app verzint geen storing.
 *
 * Plain ESM-JavaScript met createRequire voor de CommonJS protobuf-library:
 * de TS-variant crashte op Vercel (ESM-runtime door "type":"module").
 * Bronkeuze en regels: docs/besluit-storingsbron.md
 */
import { createRequire } from 'node:module'
import { filterFerryAlerts } from './_lib/ferryAlerts.mjs'
import { createAlertsFeed } from './_lib/alertsFeed.mjs'

const require = createRequire(import.meta.url)
// Module-niveau: blijft bewaard zolang de serverless-instance warm is.
const getFeed = createAlertsFeed()

export default async function handler(_req, res) {
  try {
    const { transit_realtime } = require('gtfs-realtime-bindings')
    const { buf, at, stale } = await getFeed()
    const feed = transit_realtime.FeedMessage.decode(buf)
    const plain = transit_realtime.FeedMessage.toObject(feed, { longs: String, enums: String })
    const alerts = filterFerryAlerts(plain.entity ?? [], Math.floor(Date.now() / 1000))
    // Verouderde kopie (bron weigert): kort cachen zodat we snel herstellen.
    res.setHeader(
      'Cache-Control',
      stale ? 's-maxage=15' : 's-maxage=120, stale-while-revalidate=600',
    )
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.status(200).json({
      updated: new Date(at).toISOString(),
      alerts,
      ...(stale ? { stale: true } : {}),
    })
  } catch (e) {
    // Kort cachen en de fout benoemen: zichtbaar falen in plaats van een 500.
    // 15 s, niet langer: één 429 mag de banner niet een minuut stilleggen.
    res.setHeader('Cache-Control', 's-maxage=15')
    res.status(200).json({
      updated: new Date().toISOString(),
      alerts: [],
      degraded: true,
      error: e instanceof Error ? e.message : String(e),
    })
  }
}
