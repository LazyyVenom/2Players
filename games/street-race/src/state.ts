import { floatsOf, readFields, settle, sizeOf, writeFields } from '../../../packages/engine/src/fields.ts'
import type { Field } from '../../../packages/engine/src/fields.ts'
import { streetRaceMeta } from './meta.ts'
import { END } from './road.ts'

export const Phase = { Ready: 0, Race: 1, Over: 2 } as const
export const READY = 120
/** Whoever is ahead by then has won, so a player who does not drive cannot hold up the other. */
export const LIMIT_STEPS = 90 * 60

/** Units a second. */
export const TOP = 12500
export const NITRO_TOP = 17500
/** Room for the tow and the catching up. */
const MAX_SPEED = NITRO_TOP * 1.12
export const CAR_W = 0.4
export const CAR_L = 420
/** Cars start here, which is also how far the camera is behind them. */
export const START_Z = 1850
/** As far off the road as a car can go. A round number in binary, so it survives being sent. */
export const EDGE = 1.5
export const NOTE_STEPS = 54
export const Note = { None: 0, Close: 1, Crash: 2 } as const

export interface Car {
  z: number; x: number; v: number
  /** Sideways speed from being hit. */
  push: number
  /** Nitro left, 0 to 1. */
  tank: number
  /** Smoothed, for steering and for leaning into it. */
  steer: number; slide: number
  /** Seconds until a crash is over. */
  hurt: number
  nitro: number; brake: number
  /** The last thing that happened, and how many steps ago (0 for none). */
  note: number; noteT: number
  /** Steps since the two cars touched, 0 for none. */
  bump: number
  /** Character number. Only ever read when drawing. */
  look: number
}

export interface State {
  tick: number
  /** Where the traffic is follows from this and the clock alone. */
  seed: number
  phase: number
  phaseT: number
  clock: number
  /** Who is ahead. It changes only once the other is clearly past. */
  first: number
  cars: [Car, Car]
}

const CAR_FIELDS: readonly Field<Car>[] = [
  ['z', 'f32', 0, END], ['x', 'f32', -EDGE, EDGE], ['v', 'f32', 0, MAX_SPEED], ['push', 'f32', -4, 4],
  ['tank', 'f32', 0, 1], ['steer', 'f32', -1, 1], ['slide', 'f32', -1, 1], ['hurt', 'f32', 0, 1],
  ['nitro', 'u8', 0, 1], ['brake', 'u8', 0, 1], ['note', 'u8', 0, 2], ['noteT', 'u8', 0, NOTE_STEPS],
  ['bump', 'u8', 0, 20], ['look', 'u8', 0, streetRaceMeta.characters!.length - 1],
]
const MATCH_FIELDS: readonly Field<Omit<State, 'cars'>>[] = [
  ['tick', 'u32', 0, 0xffffffff], ['seed', 'u32', 0, 0xffffffff], ['phase', 'u8', 0, 2], ['phaseT', 'u8', 0, READY],
  ['clock', 'u16', 0, LIMIT_STEPS], ['first', 'u8', 0, 1],
]
const FLOATS = floatsOf(CAR_FIELDS)
export const ENCODED_SIZE = sizeOf(MATCH_FIELDS) + 2 * sizeOf(CAR_FIELDS)

export function encode(s: State): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(ENCODED_SIZE))
  let at = writeFields(view, 0, s, MATCH_FIELDS)
  at = writeFields(view, at, s.cars[0], CAR_FIELDS)
  writeFields(view, at, s.cars[1], CAR_FIELDS)
  return view.buffer as ArrayBuffer
}

export function decode(data: ArrayBuffer): State {
  if (data.byteLength !== ENCODED_SIZE) throw new Error('street race: bad size')
  const view = new DataView(data)
  const s = blankState(0)
  let at = readFields(view, 0, s, MATCH_FIELDS)
  at = readFields(view, at, s.cars[0], CAR_FIELDS)
  readFields(view, at, s.cars[1], CAR_FIELDS)
  return s
}

export function settleState(s: State): void {
  settle(s.cars[0], FLOATS)
  settle(s.cars[1], FLOATS)
}

const blankCar = (x: number): Car => ({
  z: START_Z, x: Math.fround(x), v: 0, push: 0, tank: Math.fround(0.35), steer: 0, slide: 0, hurt: 0,
  nitro: 0, brake: 0, note: 0, noteT: 0, bump: 0, look: 0,
})
export const blankState = (seed: number): State => ({
  tick: 0, seed: seed >>> 0, phase: Phase.Ready, phaseT: READY, clock: 0, first: 0, cars: [blankCar(-0.33), blankCar(0.33)],
})
export const cloneState = (s: State): State => ({ ...s, cars: [{ ...s.cars[0] }, { ...s.cars[1] }] })

/** Blends where the cars are. Everything else comes from the later state. */
export function interpolate(a: State, b: State, t: number): State {
  const s = cloneState(b)
  for (const i of [0, 1] as const) {
    const p = a.cars[i], q = b.cars[i], o = s.cars[i]
    if (Math.abs(p.z - q.z) > 3000) continue
    o.z = p.z + (q.z - p.z) * t
    o.x = p.x + (q.x - p.x) * t
    o.slide = p.slide + (q.slide - p.slide) * t
    o.steer = p.steer + (q.steer - p.steer) * t
  }
  return s
}
