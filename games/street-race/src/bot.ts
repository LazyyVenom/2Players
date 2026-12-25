import type { Input, Side } from '../../../packages/engine/src/types.ts'
import { BRAKE, LEFT, NITRO, RIGHT } from './meta.ts'
import { curveAt } from './road.ts'
import { GRIP, PULL } from './sim.ts'
import { CAR_W, Phase, TOP } from './state.ts'
import type { State } from './state.ts'
import { trafficFor, whereIs } from './traffic.ts'

const CHOICES = [-0.66, -0.33, 0, 0.33, 0.66]
const FAR = 9000

/** Goes for the emptiest part of the road, and makes up its mind only a few times a second. */
export function createBot(seed: number): (s: State, side: Side) => Input {
  let rng = (seed ^ 0x9e3779b9) >>> 0
  const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32
  let aim: number | null = null
  let burning = false

  return (s, side) => {
    if (s.phase !== Phase.Race) return 0
    const me = s.cars[side], them = s.cars[side === 0 ? 1 : 0]
    const near = trafficFor(s.seed).map((t) => ({ x: t.x, dz: whereIs(t, s.clock) - me.z })).filter((t) => t.dz > -200 && t.dz < FAR)
    if (aim === null) aim = me.x
    if (random() < 0.11) {
      let best = -Infinity
      for (const x of CHOICES) {
        let good = random() * 0.25 - Math.abs(x - me.x) * 0.5
        for (const t of near) if (Math.abs(t.x - x) < CAR_W * 1.05) good -= 4 * (1 - t.dz / FAR)
        if (Math.abs(them.z - me.z) < 900 && Math.abs(them.x - x) < CAR_W) good -= 0.4
        if (good > best) {
          best = good
          aim = x
        }
      }
    }
    const fast = me.v / TOP
    const want = (aim - me.x) * 6 + (curveAt(me.z) * PULL * fast * fast) / GRIP
    const ahead = near.filter((t) => t.dz > 0 && Math.abs(t.x - me.x) < CAR_W)
    burning = !ahead.some((t) => t.dz < 7000) && Math.abs(curveAt(me.z + 4000)) < 3 && me.tank > (burning ? 0.02 : 0.5)
    // Far in front it takes it easy, so there is somebody to race.
    const lead = me.z - them.z
    if (lead > 8000) burning = false
    const steer = random() < Math.abs(want) ? (want > 0 ? RIGHT : LEFT) : 0
    return steer | (burning ? NITRO : 0) | (ahead.some((t) => t.dz < 1100) && fast > 0.8 && random() < 0.5 ? BRAKE : 0) | (lead > 16000 && random() < 0.16 ? BRAKE : 0)
  }
}
