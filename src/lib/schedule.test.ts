import { describe, expect, it } from 'vitest'
import { CONNECTIONS, lastDeparture } from './schedule'

/** Seconden sinds maandag 00:00. weekday: 0 = maandag. */
const at = (weekday: number, hour: number, minute = 0) => weekday * 86400 + hour * 3600 + minute * 60

describe('lastDeparture', () => {
  const heen = { from: 'centraalstation', to: 'ijplein' } // F2

  it('geeft de laatste pont van de dag met een aftelling', () => {
    const last = lastDeparture({ ...heen, nowSecondOfWeek: at(0, 12) })
    expect(last?.dep).toBe('23:56')
    expect(last?.secondsUntil).toBe(1436 * 60 - 12 * 3600)
  })

  it('geeft null zodra de laatste pont weg is', () => {
    expect(lastDeparture({ ...heen, nowSecondOfWeek: at(0, 23, 59) })).toBeNull()
  })

  it('geeft de laatste pont op de seconde zelf nog terug', () => {
    const last = lastDeparture({ ...heen, nowSecondOfWeek: at(0, 23, 56) })
    expect(last?.secondsUntil).toBe(0)
  })

  it('rekent een afvaart na middernacht bij de dag ervoor', () => {
    // F4 vrijdag: laatste afvaart m=1635, dus zaterdag 03:15. Zaterdag 03:00 is hij nog niet weg.
    const last = lastDeparture({ from: 'centraalstation', to: 'ndsmwerf', nowSecondOfWeek: at(5, 3) })
    expect(last?.dep).toBe('03:15')
    expect(last?.secondsUntil).toBe((1635 - 1440 - 180) * 60)
  })

  it('wijst na die laatste pont naar de aankomende avond', () => {
    // Zaterdag 03:30: vrijdag is klaar. Zaterdagavond (m=1635) is de volgende laatste pont.
    const last = lastDeparture({ from: 'centraalstation', to: 'ndsmwerf', nowSecondOfWeek: at(5, 3, 30) })
    expect(last?.secondsUntil).toBe((1635 - 210) * 60)
  })

  it('werkt rond de zondag-maandag grens', () => {
    // F4 zondag: laatste m=1545 (01:45 maandag). Maandag 01:00 is hij nog niet weg.
    const last = lastDeparture({ from: 'centraalstation', to: 'ndsmwerf', nowSecondOfWeek: at(0, 1) })
    expect(last?.dep).toBe('01:45')
    expect(last?.secondsUntil).toBe(45 * 60)
  })

  it('laat lijnen die doorvaren met rust (F3, F20)', () => {
    for (const wd of [0, 4, 5, 6]) {
      expect(lastDeparture({ from: 'centraalstation', to: 'buiksloterweg', nowSecondOfWeek: at(wd, 21) })).toBeNull()
      expect(lastDeparture({ from: 'hempontplein', to: 'zaandam', nowSecondOfWeek: at(wd, 21) })).toBeNull()
    }
  })

  it('geeft voor elke verbinding en elk uur van de week nooit een fout of negatieve aftelling', () => {
    for (const c of CONNECTIONS) {
      for (let h = 0; h < 7 * 24; h += 1) {
        const last = lastDeparture({ from: c.from, to: c.to, nowSecondOfWeek: h * 3600 + 1799 })
        if (last) {
          expect(last.secondsUntil).toBeGreaterThanOrEqual(0)
          expect(last.secondsUntil).toBeLessThan(2 * 86400)
        }
      }
    }
  })
})
