import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ButtonState } from './controls.ts'
import { filterChat } from './filter.ts'
import { cleanChat } from './link.ts'
import { fit } from './stage.ts'
import { MAX_CATCH_UP, Stepper } from './stepper.ts'
import { linkPair } from './testing.ts'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('Stepper', () => {
  const count = (frameMs: number, frames: number) => {
    const s = new Stepper()
    let steps = 0
    for (let i = 0; i <= frames; i++) s.advance(i * frameMs, () => steps++)
    return steps
  }
  it.each([[1000 / 60, 60], [1000 / 144, 144], [1000 / 30, 30]])('makes 60 steps a second at %f ms frames', (ms, frames) => {
    expect(Math.abs(count(ms, frames) - 60)).toBeLessThanOrEqual(1)
  })
  it('limits catch-up after a stall and forgets the rest', () => {
    const s = new Stepper()
    let steps = 0
    s.advance(0, () => steps++)
    s.advance(60_000, () => steps++)
    expect(steps).toBe(MAX_CATCH_UP)
    s.advance(60_001, () => steps++)
    expect(steps).toBe(MAX_CATCH_UP)
  })
  it('returns the position between steps', () => {
    const s = new Stepper()
    s.advance(0, () => {})
    expect(s.advance(25, () => {})).toBeCloseTo(0.5)
  })
})

describe('ButtonState', () => {
  it('remembers a tap shorter than a step, once', () => {
    const b = new ButtonState()
    b.press('KeyA', 1)
    b.release('KeyA')
    expect([b.read(), b.read()]).toEqual([1, 0])
  })
  it('combines touch with keys, and two keys for one button', () => {
    const b = new ButtonState()
    b.press('KeyA', 1)
    b.press('ArrowLeft', 1)
    b.setTouch(8)
    b.release('KeyA')
    b.read()
    expect(b.read()).toBe(9)
    b.clearKeys()
    expect(b.read()).toBe(8)
  })
})

it('fits the canvas box, keeps the aspect ratio and caps the pixel ratio', () => {
  expect(fit(400, 100, 3, 200, 100)).toEqual({ width: 800, height: 200, scale: 2, x: 200, y: 0 })
})

describe('chat', () => {
  it.each([
    'Scunthorpe', 'shiitake', 'Penistone', 'classic assassin', 'Niger', 'Fagin', 'Dick and Pussycat', 'cocktail', 'therapist', 'what the hell',
  ])('leaves "%s" alone', (text) => expect(filterChat(text)).toBe(text))

  it.each([
    ['fuck you', '**** you'], ['FUUUCKING hell', '********* hell'], ['you sh1t!', 'you ****!'], ['b!tches', '*******'],
  ])('filters "%s"', (text, out) => expect(filterChat(text)).toBe(out))

  it('is fast on hostile text', () => {
    vi.useRealTimers()
    const start = performance.now()
    for (const c of 'fsnigt') filterChat(c.repeat(200) + ' '.repeat(3))
    expect(performance.now() - start).toBeLessThan(100)
  })

  it('cleans and limits text', () => {
    expect(cleanChat('  a\n\nb\u202e\u0000c ')).toBe('a b c')
    expect(cleanChat('x'.repeat(500))).toHaveLength(200)
    expect(cleanChat('x'.repeat(199) + '😀')).toBe('x'.repeat(199))
  })

  it('delivers lines, filtered only for the receiver, including ones sent before anyone listens', async () => {
    const { host, guest } = linkPair({ latency: 10 })
    const mine: string[] = [], theirs: string[] = []
    host.onChat((l) => mine.push(l.from + ':' + l.text))
    expect(host.sendChat('shit, nice')).toBe(true)
    expect(host.sendChat('   ')).toBe(false)
    await vi.advanceTimersByTimeAsync(20)
    guest.onChat((l) => theirs.push(l.from + ':' + l.text))
    expect(mine).toEqual(['me:shit, nice'])
    expect(theirs).toEqual(['them:****, nice'])
  })

  it('is rate-limited in both directions', () => {
    const { host, guest } = linkPair()
    expect(Array.from({ length: 20 }, () => host.sendChat('hi')).filter(Boolean)).toHaveLength(5)
    let got = 0
    guest.onChat(() => got++)
    for (let i = 0; i < 100; i++) guest.receiveEvent('{"t":"chat","text":"spam"}')
    expect(got).toBe(10)
  })
})
