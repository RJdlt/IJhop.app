import { describe, expect, it } from 'vitest'
import { createAlertsFeed, retryAfterMs } from './alertsFeed.mjs'

const ok = (bytes = [1, 2, 3]) => ({
  ok: true,
  status: 200,
  headers: new Headers(),
  arrayBuffer: async () => new Uint8Array(bytes).buffer,
})
const limited = (retryAfter) => ({
  ok: false,
  status: 429,
  headers: new Headers(retryAfter ? { 'retry-after': retryAfter } : {}),
  arrayBuffer: async () => new ArrayBuffer(0),
})

function setup(responses, opts = {}) {
  let t = 1_000_000
  let calls = 0
  const queue = [...responses]
  const feed = createAlertsFeed({
    now: () => t,
    fetchImpl: async () => {
      calls++
      const next = queue.length > 1 ? queue.shift() : queue[0]
      if (next instanceof Error) throw next
      return next
    },
    ...opts,
  })
  return { feed, advance: (ms) => (t += ms), calls: () => calls }
}

describe('retryAfterMs', () => {
  it('gebruikt seconden, een datum of de standaard, begrensd', () => {
    expect(retryAfterMs('10', 0)).toBe(10_000)
    expect(retryAfterMs(null, 0)).toBe(30_000)
    expect(retryAfterMs('0', 0)).toBe(30_000)
    expect(retryAfterMs('99999', 0)).toBe(300_000)
    expect(retryAfterMs('onzin', 0)).toBe(30_000)
  })
})

describe('createAlertsFeed', () => {
  it('haalt op en hergebruikt het antwoord binnen het minimale interval', async () => {
    const { feed, advance, calls } = setup([ok()])
    const a = await feed()
    advance(5_000)
    const b = await feed()
    expect(calls()).toBe(1)
    expect(b.stale).toBe(false)
    expect(a.buf).toBe(b.buf)
  })

  it('laat gelijktijdige aanvragen een fetch delen', async () => {
    const { feed, calls } = setup([ok()])
    await Promise.all([feed(), feed(), feed()])
    expect(calls()).toBe(1)
  })

  it('geeft bij 429 het laatste goede antwoord terug als stale', async () => {
    const { feed, advance } = setup([ok([9]), limited()])
    await feed()
    advance(60_000)
    const r = await feed()
    expect(r.stale).toBe(true)
    expect([...r.buf]).toEqual([9])
  })

  it('wacht na een 429 en belt de bron dan niet opnieuw', async () => {
    const { feed, advance, calls } = setup([ok(), limited('60'), ok()])
    await feed()
    advance(30_000)
    await feed()
    expect(calls()).toBe(2)
    advance(25_000)
    const r = await feed()
    expect(calls()).toBe(2)
    expect(r.stale).toBe(true)
    advance(40_000)
    const verse = await feed()
    expect(calls()).toBe(3)
    expect(verse.stale).toBe(false)
  })

  it('gooit zonder bruikbare kopie', async () => {
    const { feed } = setup([limited()])
    await expect(feed()).rejects.toThrow('upstream 429')
  })

  it('gooit als de kopie te oud is', async () => {
    const { feed, advance } = setup([ok(), limited()], { maxStaleMs: 10 * 60_000 })
    await feed()
    advance(11 * 60_000)
    await expect(feed()).rejects.toThrow('upstream 429')
  })

  it('vangt netwerkfouten en 5xx op met de kopie', async () => {
    const { feed, advance } = setup([
      ok(),
      new Error('timeout'),
      { ok: false, status: 503, headers: new Headers() },
    ])
    await feed()
    advance(30_000)
    expect((await feed()).stale).toBe(true)
    advance(30_000)
    expect((await feed()).stale).toBe(true)
  })
})
