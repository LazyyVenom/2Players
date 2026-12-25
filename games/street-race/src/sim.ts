import { CHARACTER_SHIFT } from '../../../packages/engine/src/types.ts'
import type { Hud, Input, Result } from '../../../packages/engine/src/types.ts'
import { BRAKE, LEFT, NITRO, RIGHT, streetRaceMeta } from './meta.ts'
import { END, FINISH, curveAt } from './road.ts'
import { CAR_L, CAR_W, EDGE, LIMIT_STEPS, NITRO_TOP, NOTE_STEPS, Note, Phase, READY, TOP, blankState, settleState } from './state.ts'
import type { Car, State } from './state.ts'
import { trafficFor, whereIs } from './traffic.ts'
import type { Other } from './traffic.ts'

const LOOKS = streetRaceMeta.characters!.length
const SUBSTEPS = 2
const DT = 1 / 60 / SUBSTEPS
/** How hard bends push outwards at top speed. */
export const PULL = 0.19
export const GRIP = 1.55
/** Cars drawn this far apart just miss each other. */
const TOUCH = CAR_W * 0.82
const PUSH_KEPT = 0.9592
/** Units of road in a metre, for the numbers on screen. */
export const METRE = 210

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

export const createState = (seed: number): State => blankState(seed)

function tell(c: Car, note: number): void {
  c.note = note
  c.noteT = 1
}

function drive(c: Car, input: Input, other: Car): void {
  const fast = c.v / TOP, bend = curveAt(c.z)
  const steer = (input & RIGHT ? 1 : 0) - (input & LEFT ? 1 : 0)
  c.brake = input & BRAKE ? 1 : 0
  c.hurt = Math.max(0, c.hurt - DT)
  c.nitro = input & NITRO && c.tank > 0 && !c.hurt && !c.brake ? 1 : 0
  if (c.nitro) c.tank -= DT / 2.6
  else c.tank += DT * 0.02
  // Turning hard into a fast bend slides the back out, which fills the tank.
  const sliding = steer !== 0 && bend * steer > 2 && fast > 0.7
  c.slide += ((sliding ? steer : 0) - c.slide) * 5 * DT
  if (sliding) c.tank += DT * 0.22
  c.tank = clamp(c.tank, 0, 1)

  // The air right behind the other car is easier to push through.
  const gap = other.z - c.z
  const tow = gap > 300 && gap < 3500 && Math.abs(other.x - c.x) < 0.28
  const off = Math.abs(c.x) > 1.02
  let top = (c.nitro ? NITRO_TOP : TOP) * (tow ? 1.05 : 1) * (1 + clamp(gap / 60000, -0.06, 0.06))
  if (off) top = Math.min(top, TOP * 0.45)
  if (c.hurt) top = Math.min(top, TOP * 0.55)
  if (c.brake) top = 0
  const slower = c.brake ? 11000 : off || c.hurt ? 14000 : 3500
  const faster = c.nitro ? 9500 : 5200 * (1.25 - Math.min(1, fast))
  c.v += clamp(top - c.v, -slower * DT, faster * DT)
  c.steer += (steer - c.steer) * 9 * DT
  c.push *= PUSH_KEPT
  c.x = clamp(c.x + (c.steer * GRIP * Math.min(1, fast * 1.6) - bend * PULL * fast * fast + c.push) * DT, -EDGE, EDGE)
  c.z = Math.min(END, c.z + c.v * DT)
}

/** `was` is how far along the car was a moment ago, to see whom it has just passed. */
function meet(c: Car, was: number, traffic: Other[], clock: number): void {
  for (const t of traffic) {
    const at = whereIs(t, clock), dz = at - c.z
    if (dz > 2000 || dz < -2000) continue
    const dx = c.x - t.x, wide = Math.abs(dx)
    if (dz > 0 && dz < CAR_L && wide < TOUCH && c.v > t.v && !c.hurt) {
      c.v = t.v * 0.75
      c.hurt = 0.55
      c.push = dx < 0 ? -2.1 : 2.1
      tell(c, Note.Crash)
    } else if (dz < 0 && at - was >= 0 && wide < CAR_W * 1.5 && c.v > t.v + 3000 && !c.hurt) {
      c.tank = Math.min(1, c.tank + 0.16)
      tell(c, Note.Close)
    }
  }
}

function bump(a: Car, b: Car): void {
  const dz = b.z - a.z, dx = b.x - a.x
  if (Math.abs(dz) > CAR_L || Math.abs(dx) > CAR_W * 0.95 || a.bump) return
  a.bump = b.bump = 1
  if (Math.abs(dx) > CAR_W * 0.45) {
    const hit = (dx < 0 ? -1 : 1) * (0.7 + Math.abs(a.steer - b.steer) * 0.7)
    b.push = hit
    a.push = -hit
    return
  }
  // From behind: the one in front is shoved on, the one behind loses a little and slips to the side.
  const [back, front] = dz > 0 ? [a, b] : [b, a]
  if (back.v > front.v) {
    const v = back.v
    back.v = front.v * 0.96
    front.v = Math.min(NITRO_TOP, v * 1.02)
  }
  back.push += back.x < front.x || (back.x === front.x && back === a) ? -0.6 : 0.6
}

export function step(s: State, inputs: readonly [Input, Input]): void {
  if (s.phase === Phase.Over) return
  s.tick = (s.tick + 1) >>> 0
  const [a, b] = s.cars
  for (const i of [0, 1] as const) {
    const c = s.cars[i], look = (inputs[i] >>> CHARACTER_SHIFT) & 15
    c.look = look < LOOKS ? look : 0
    if (c.noteT > 0 && ++c.noteT > NOTE_STEPS) c.noteT = c.note = 0
    if (c.bump > 0 && ++c.bump > 20) c.bump = 0
  }
  if (s.phase === Phase.Ready) {
    if (--s.phaseT <= 0) {
      s.phaseT = 0
      s.phase = Phase.Race
    }
    return
  }
  const traffic = trafficFor(s.seed)
  for (let i = 0; i < SUBSTEPS; i++) {
    const clock = s.clock + (i + 1) / SUBSTEPS
    const az = a.z, bz = b.z
    drive(a, inputs[0], { ...b })
    drive(b, inputs[1], { ...a, z: az })
    // Traffic moves too, so where a car was is measured against where the traffic is now.
    meet(a, az, traffic, clock)
    meet(b, bz, traffic, clock)
    bump(a, b)
  }
  s.clock++
  const lead = a.z - b.z
  if (Math.abs(lead) > 160) s.first = lead > 0 ? 0 : 1
  if (Math.max(a.z, b.z) >= FINISH || s.clock >= LIMIT_STEPS) {
    s.phase = Phase.Over
    if (lead !== 0) s.first = lead > 0 ? 0 : 1
  }
  settleState(s)
}

export function result(s: State): Result {
  if (s.phase !== Phase.Over) return null
  return { winner: s.cars[0].z === s.cars[1].z ? null : (s.first as 0 | 1) }
}

export function hud(s: State): Hud {
  const over = result(s)
  const gap = Math.round(Math.abs(s.cars[0].z - s.cars[1].z) / METRE)
  return {
    score: [over?.winner === 0 ? 1 : 0, over?.winner === 1 ? 1 : 0],
    labels: s.clock < 30 ? ['-', '-'] : s.first === 0 ? ['1st', '2nd'] : ['2nd', '1st'],
    summary: over?.winner == null ? '' : gap < 1 ? 'By a nose' : `By ${gap} m`,
    secondsLeft: Math.ceil((LIMIT_STEPS - s.clock) / 60),
    banner: s.phase === Phase.Ready ? String(Math.max(1, Math.ceil(s.phaseT / (READY / 3)))) : s.phase === Phase.Race && s.clock < 45 ? 'Go!' : null,
    characters: [s.cars[0].look, s.cars[1].look],
  }
}

export function skip(s: State): void {
  if (s.phase === Phase.Ready) s.phaseT = Math.min(s.phaseT, 1)
}
