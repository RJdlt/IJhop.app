import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildShareUrl, fillTemplate, parseSharedLanding, shareOrCopy } from './share'

const lines = { F2: { connects: ['centraal', 'ndsm'] }, F3: { connects: ['a', 'b'] } }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('buildShareUrl en parseSharedLanding', () => {
  it('maakt een link met lijn, halte en ref=share', () => {
    const url = new URL(buildShareUrl('https://ijhop.app', { line: 'F2', from: 'ndsm' }))
    expect(url.origin).toBe('https://ijhop.app')
    expect(url.pathname).toBe('/')
    expect(url.searchParams.get('line')).toBe('F2')
    expect(url.searchParams.get('from')).toBe('ndsm')
    expect(url.searchParams.get('ref')).toBe('share')
  })

  it('leest de link terug: heenrichting niet omgedraaid, terugrichting wel', () => {
    const heen = new URL(buildShareUrl('https://ijhop.app', { line: 'F2', from: 'centraal' }))
    const terug = new URL(buildShareUrl('https://ijhop.app', { line: 'F2', from: 'ndsm' }))
    expect(parseSharedLanding(heen.search, lines)).toEqual({ line: 'F2', flipped: false })
    expect(parseSharedLanding(terug.search, lines)).toEqual({ line: 'F2', flipped: true })
  })

  it('overleeft halte-ids met bijzondere tekens', () => {
    const l = { F9: { connects: ['a&b=c', 'x y'] } }
    const url = new URL(buildShareUrl('https://ijhop.app', { line: 'F9', from: 'x y' }))
    expect(parseSharedLanding(url.search, l)).toEqual({ line: 'F9', flipped: true })
  })

  it('negeert links zonder ref=share, met onbekende lijn of zonder lijn', () => {
    expect(parseSharedLanding('?line=F2&from=ndsm', lines)).toBeNull()
    expect(parseSharedLanding('?line=F99&ref=share', lines)).toBeNull()
    expect(parseSharedLanding('?ref=share', lines)).toBeNull()
    expect(parseSharedLanding('', lines)).toBeNull()
  })

  it('laat prototype-namen niet door als lijn', () => {
    expect(parseSharedLanding('?line=constructor&ref=share', lines)).toBeNull()
    expect(parseSharedLanding('?line=__proto__&ref=share', lines)).toBeNull()
  })
})

describe('fillTemplate', () => {
  it('vult placeholders in en laat onbekende staan', () => {
    expect(fillTemplate('Pont {line} om {time}', { line: 'F2', time: '18:05' })).toBe('Pont F2 om 18:05')
    expect(fillTemplate('Pont {line} {onbekend}', { line: 'F2' })).toBe('Pont F2 {onbekend}')
  })
})

describe('shareOrCopy', () => {
  const data = { title: 'IJhop', text: 'Pont F2', url: 'https://ijhop.app/?ref=share' }

  it('gebruikt het systeemmenu als dat er is', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    expect(await shareOrCopy(data)).toBe('shared')
    expect(share).toHaveBeenCalledWith(data)
  })

  it('valt niet terug op kopiëren als de gebruiker annuleert', async () => {
    const writeText = vi.fn()
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue({ name: 'AbortError' }),
      clipboard: { writeText },
    })
    expect(await shareOrCopy(data)).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('kopieert tekst en link zonder systeemmenu', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await shareOrCopy(data)).toBe('copied')
    expect(writeText).toHaveBeenCalledWith('Pont F2 https://ijhop.app/?ref=share')
  })

  it('kopieert ook als het systeemmenu met een andere fout faalt', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }),
      clipboard: { writeText },
    })
    expect(await shareOrCopy(data)).toBe('copied')
  })

  it('meldt failed als niets beschikbaar is of het klembord weigert', async () => {
    vi.stubGlobal('navigator', {})
    expect(await shareOrCopy(data)).toBe('failed')
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('nee')) } })
    expect(await shareOrCopy(data)).toBe('failed')
  })
})

describe('app delen', () => {
  it('maakt een link naar de app zelf met ref=share en src=app', async () => {
    const { buildAppShareUrl } = await import('./share')
    const url = new URL(buildAppShareUrl('https://ijhop.app'))
    expect(url.pathname).toBe('/')
    expect(url.searchParams.get('ref')).toBe('share')
    expect(url.searchParams.get('src')).toBe('app')
    expect(url.searchParams.has('line')).toBe(false)
  })

  it('herkent een bezoek via delen, met of zonder lijn', async () => {
    const { isShareVisit } = await import('./share')
    expect(isShareVisit('?ref=share&src=app')).toBe(true)
    expect(isShareVisit('?line=F2&from=ndsm&ref=share')).toBe(true)
    expect(isShareVisit('?ref=twitter')).toBe(false)
    expect(isShareVisit('')).toBe(false)
  })

  it('geeft bij een app-link geen lijn terug, dus het scherm blijft zoals het was', () => {
    expect(parseSharedLanding('?ref=share&src=app', lines)).toBeNull()
  })
})
