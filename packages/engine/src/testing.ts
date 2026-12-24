/** Test helpers: a tiny game and a simulated connection. Not exported from the package. */
import { PeerLink } from './link.ts'
import type { GameModule } from './types.ts'

export interface Tiny { step: number; x: [number, number]; score: [number, number] }

/** Two runners; reaching x=100 scores and resets both. Ends after `length` steps. */
export const tinyGame = (length = 600): GameModule<Tiny, null> => ({
  meta: {
    id: 'tiny', name: 'Tiny', tagline: '', width: 200, height: 100,
    controls: [
      { button: 1, label: 'Back', keys: ['KeyA'], zone: 'left' },
      { button: 2, label: 'Go', keys: ['KeyD'], zone: 'right' },
    ],
  },
  createState: () => ({ step: 0, x: [0, 0], score: [0, 0] }),
  step(s, inputs) {
    s.step++
    for (const i of [0, 1] as const) {
      s.x[i] += (inputs[i] & 2 ? 1 : 0) - (inputs[i] & 1 ? 1 : 0)
      if (s.x[i] >= 100) {
        s.score[i]++
        s.x = [0, 0]
      }
    }
  },
  clone: (s) => ({ step: s.step, x: [...s.x], score: [...s.score] }),
  encode: (s) => new Float64Array([s.step, ...s.x, ...s.score]).buffer,
  decode(data) {
    const v = [...new Float64Array(data)]
    if (v.length !== 5 || !v.every(Number.isFinite)) throw new Error('bad state')
    return { step: v[0]!, x: [v[1]!, v[2]!], score: [v[3]!, v[4]!] }
  },
  interpolate: (a, b, t) => ({ ...b, x: [a.x[0] + (b.x[0] - a.x[0]) * t, a.x[1] + (b.x[1] - a.x[1]) * t] }),
  loadArt: async () => null,
  draw() {},
  createBot: () => () => 2,
  hud: (s) => ({ score: [...s.score], secondsLeft: (length - s.step) / 60, banner: null }),
  result: (s) => s.step < length ? null
    : { winner: s.score[0] === s.score[1] ? null : s.score[0] > s.score[1] ? 0 : 1 },
})

export function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

export interface Network { latency: number; jitter: number; loss: number; stateDown: boolean }

/** Two links joined by a network that delays, reorders and drops state packets. Events stay ordered. */
export function linkPair(options: Partial<Network> = {}, seed = 1) {
  const net: Network = { latency: 0, jitter: 0, loss: 0, stateDown: false, ...options }
  const rand = random(seed)
  const links: PeerLink[] = []
  const make = (other: number) => {
    let eventsAt = 0
    const closed = () => links[1 - other]!.status !== 'open'
    return new PeerLink({
      sendState(data) {
        if (closed()) throw new Error('closed')
        if (net.stateDown || rand() < net.loss) return
        setTimeout(() => links[other]!.receiveState(data), net.latency + rand() * net.jitter)
      },
      sendEvent(data) {
        eventsAt = Math.max(eventsAt, performance.now() + net.latency + rand() * net.jitter)
        setTimeout(() => links[other]!.receiveEvent(data), eventsAt - performance.now())
      },
      close() {},
    })
  }
  links.push(make(1), make(0))
  return { host: links[0]!, guest: links[1]!, net }
}
