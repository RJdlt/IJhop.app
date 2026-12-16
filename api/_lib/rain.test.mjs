import { describe, expect, it } from 'vitest'
import { parseCoords, parseRaintext, roundCoord, valueToMmh } from './rain.mjs'

describe('valueToMmh', () => {
  it('geeft 0 voor droog en volgt de formule van Buienradar', () => {
    expect(valueToMmh(0)).toBe(0)
    expect(valueToMmh(109)).toBe(1)
    expect(valueToMmh(77)).toBe(0.1)
    expect(valueToMmh(141)).toBe(10)
  })
  it('vangt onzin op', () => {
    expect(valueToMmh(NaN)).toBe(0)
    expect(valueToMmh(-5)).toBe(0)
  })
})

describe('parseRaintext', () => {
  it('leest de regels en laat onbegrepen regels vallen', () => {
    const text = '000|12:00\n077|12:05\nrommel\n109|12:10\n'
    expect(parseRaintext(text)).toEqual([
      { m: 720, mmh: 0 },
      { m: 725, mmh: 0.1 },
      { m: 730, mmh: 1 },
    ])
  })
  it('loopt door voorbij middernacht', () => {
    const pts = parseRaintext('000|23:50\n000|23:55\n000|00:00\n000|00:05')
    expect(pts.map((p) => p.m)).toEqual([1430, 1435, 1440, 1445])
  })
  it('geeft een lege lijst bij niets of onzin', () => {
    expect(parseRaintext('')).toEqual([])
    expect(parseRaintext(undefined)).toEqual([])
    expect(parseRaintext('<html>fout</html>')).toEqual([])
  })
  it('weigert waarden boven 255 en onmogelijke tijden', () => {
    expect(parseRaintext('300|12:00\n010|25:00')).toEqual([])
  })
})

describe('parseCoords', () => {
  it('rondt af op twee decimalen', () => {
    expect(parseCoords({ lat: '52.38082', lon: '4.899156' })).toEqual({ lat: 52.38, lon: 4.9 })
    expect(roundCoord(52.386)).toBe(52.39)
  })
  it('weigert rommel en plekken buiten Nederland', () => {
    expect(parseCoords({ lat: 'x', lon: '4.9' })).toBeNull()
    expect(parseCoords({})).toBeNull()
    expect(parseCoords({ lat: '48.85', lon: '2.35' })).toBeNull()
    expect(parseCoords(undefined)).toBeNull()
  })
})
