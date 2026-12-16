import rawTimetable from '../data/timetable.json'
import type { Departure, LineId, StopId, Timetable, UpcomingDeparture } from '../types'
import { SECONDS_PER_WEEK } from './time'

export const timetable = rawTimetable as unknown as Timetable

export const STOPS = timetable.stops
export const LINES = timetable.lines

export type StopPair = { from: StopId; to: StopId; line: LineId }

/** Alle gerichte verbindingen, afgeleid uit de lijnen (beide richtingen). */
export const CONNECTIONS: StopPair[] = Object.values(LINES).flatMap((l) => {
  const [a, b] = l.connects
  return [
    { from: a, to: b, line: l.name },
    { from: b, to: a, line: l.name },
  ]
})

/** Lijn-ids in dienstregeling-volgorde (F1, F2, …). */
export const LINE_IDS: LineId[] = Object.keys(LINES)

/** A scheduled sailing placed on the absolute week ring (second-of-week it departs). */
interface RingDeparture extends Departure {
  secondOfWeek: number
}

function buildRing(): RingDeparture[] {
  const ring: RingDeparture[] = []
  for (let weekday = 0; weekday < 7; weekday++) {
    const day = timetable.schedule[String(weekday)] ?? []
    for (const d of day) {
      // `m` may exceed 1440 (after-midnight sailing) → it naturally rolls into
      // the next weekday, and Sunday-night rolls back to Monday via the modulo.
      const secondOfWeek = (((weekday * 1440 + d.m) * 60) % SECONDS_PER_WEEK + SECONDS_PER_WEEK) % SECONDS_PER_WEEK
      ring.push({ ...d, secondOfWeek })
    }
  }
  ring.sort((a, b) => a.secondOfWeek - b.secondOfWeek)
  return ring
}

const RING = buildRing()

export interface NextDeparturesQuery {
  from: StopId
  to: StopId
  nowSecondOfWeek: number
  /** How many upcoming sailings to return. */
  limit?: number
}

/**
 * Returns the next sailings for a directed connection, wrapping across the end
 * of the week. Each result carries a live `secondsUntil` countdown.
 */
export function nextDepartures({
  from,
  to,
  nowSecondOfWeek,
  limit = 4,
}: NextDeparturesQuery): UpcomingDeparture[] {
  const matches = RING.filter((d) => d.from === from && d.to === to)
  const upcoming: UpcomingDeparture[] = matches.map((d) => {
    const secondsUntil = (d.secondOfWeek - nowSecondOfWeek + SECONDS_PER_WEEK) % SECONDS_PER_WEEK
    return { line: d.line, from: d.from, to: d.to, m: d.m, dep: d.dep, dur: d.dur, secondsUntil }
  })
  upcoming.sort((a, b) => a.secondsUntil - b.secondsUntil)
  return upcoming.slice(0, limit)
}

/** First sailing from a stop you can still reach given how many seconds you need to get there. */
export function firstCatchable(
  from: StopId,
  to: StopId,
  nowSecondOfWeek: number,
  travelSeconds: number,
): UpcomingDeparture | null {
  const candidates = nextDepartures({ from, to, nowSecondOfWeek, limit: 8 })
  return candidates.find((d) => d.secondsUntil >= travelSeconds) ?? null
}

export function stopName(id: StopId): string {
  return STOPS[id].name
}

/**
 * Pauze (in minuten) tussen de laatste afvaart van een dienstdag en de eerste
 * van de dag erna waaronder we spreken van een "nacht". Korter betekent dat de
 * lijn praktisch doorvaart (F3, F20, F21, F22): dan bestaat er geen laatste
 * pont om te halen en tonen we er niets over.
 */
export const NACHTPAUZE_MIN = 90

interface Dienstdag {
  last: Departure
  /** Valt er na de laatste afvaart een echte nachtpauze? */
  nachtpauze: boolean
}

const dienstdagCache = new Map<string, Dienstdag | null>()

/** De laatste afvaart van de dienstdag die op `weekday` (0 = maandag) begint. */
function dienstdag(from: StopId, to: StopId, weekday: number): Dienstdag | null {
  const wd = ((weekday % 7) + 7) % 7
  const key = `${from}|${to}|${wd}`
  const cached = dienstdagCache.get(key)
  if (cached !== undefined) return cached

  const dag = (d: number) =>
    (timetable.schedule[String(((d % 7) + 7) % 7)] ?? []).filter((x) => x.from === from && x.to === to)
  const vandaag = dag(wd)
  let result: Dienstdag | null = null
  if (vandaag.length > 0) {
    const last = vandaag.reduce((a, b) => (b.m > a.m ? b : a))
    const morgen = dag(wd + 1)
    const eersteMorgen = morgen.length > 0 ? Math.min(...morgen.map((x) => x.m)) : Infinity
    result = { last, nachtpauze: 1440 + eersteMorgen - last.m >= NACHTPAUZE_MIN }
  }
  dienstdagCache.set(key, result)
  return result
}

/**
 * De laatste pont van de dienstdag die nu loopt, voor één richting. Een afvaart
 * na middernacht hoort bij de dag ervoor, dus om 01:00 kijken we eerst naar de
 * dienstdag van gisteren.
 *
 * Geeft null als de laatste pont al weg is (de eerstvolgende afvaart is dan
 * die van de volgende ochtend, en die staat al in de klok) en bij lijnen die
 * praktisch doorvaren.
 */
export function lastDeparture({
  from,
  to,
  nowSecondOfWeek,
}: {
  from: StopId
  to: StopId
  nowSecondOfWeek: number
}): UpcomingDeparture | null {
  const weekday = Math.floor(nowSecondOfWeek / 86400)
  const nowInDay = nowSecondOfWeek % 86400

  const gisteren = dienstdag(from, to, weekday - 1)
  if (gisteren?.nachtpauze) {
    const secondsUntil = gisteren.last.m * 60 - 86400 - nowInDay
    if (secondsUntil >= 0) return { ...gisteren.last, secondsUntil }
  }
  const vandaag = dienstdag(from, to, weekday)
  if (vandaag?.nachtpauze) {
    const secondsUntil = vandaag.last.m * 60 - nowInDay
    if (secondsUntil >= 0) return { ...vandaag.last, secondsUntil }
  }
  return null
}
