/**
 * Een verbinding delen: de link, het inlezen ervan bij de ontvanger en het
 * delen zelf (systeemmenu, of kopiëren als dat er niet is).
 *
 * De link wijst naar de app zelf met de gekozen lijn en richting erin, plus
 * `ref=share`. Die laatste is wat share_landed meetbaar maakt.
 */
import type { LineId, StopId, TimetableLine } from '../types'

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed'

export interface ShareConnection {
  line: LineId
  from: StopId
}

export interface SharedLanding {
  line: LineId
  /** True als de gedeelde richting de omgekeerde (connects[1] -> connects[0]) is. */
  flipped: boolean
}

/** De deellink: `<origin>/?line=F2&from=<halte>&ref=share`. */
export function buildShareUrl(origin: string, c: ShareConnection): string {
  const url = new URL('/', origin)
  url.searchParams.set('line', c.line)
  url.searchParams.set('from', c.from)
  url.searchParams.set('ref', 'share')
  return url.toString()
}

/** De link om IJhop zelf te delen: de app, zonder lijn, met `ref=share&src=app`. */
export function buildAppShareUrl(origin: string): string {
  const url = new URL('/', origin)
  url.searchParams.set('ref', 'share')
  url.searchParams.set('src', 'app')
  return url.toString()
}

/** Is dit bezoek via een deellink binnengekomen (van een lijn of van de app)? */
export function isShareVisit(search: string): boolean {
  return new URLSearchParams(search).get('ref') === 'share'
}

/**
 * Leest een deellink terug. Geeft alleen iets terug bij `ref=share` en een lijn
 * die echt bestaat; alles wat daarvan afwijkt (handmatig aangepaste links,
 * oude lijnnamen) valt stil terug op het gewone scherm.
 */
export function parseSharedLanding(
  search: string,
  lines: Record<LineId, Pick<TimetableLine, 'connects'>>,
): SharedLanding | null {
  const params = new URLSearchParams(search)
  if (params.get('ref') !== 'share') return null
  const line = params.get('line')
  if (!line || !Object.prototype.hasOwnProperty.call(lines, line)) return null
  const [, terug] = lines[line].connects
  return { line, flipped: params.get('from') === terug }
}

/** Vult {placeholders} in een tekstsjabloon in. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (hele, key: string) => values[key] ?? hele)
}

/**
 * Deelt via het systeemmenu als dat er is, anders kopiëren naar het klembord.
 * Een geannuleerd menu is geen fout en valt dus niet terug op kopiëren.
 */
export async function shareOrCopy(data: {
  title: string
  text: string
  url: string
}): Promise<ShareResult> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share(data)
      return 'shared'
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled'
      // Andere fout (bijvoorbeeld geen gebruikersgebaar): probeer kopiëren.
    }
  }
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(`${data.text} ${data.url}`)
      return 'copied'
    }
  } catch {
    /* klembord geweigerd */
  }
  return 'failed'
}
