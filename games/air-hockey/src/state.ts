import { floatsOf, readFields, settle, sizeOf, writeFields } from '../../../packages/engine/src/fields.ts'
import type { Field } from '../../../packages/engine/src/fields.ts'
import type { Side } from '../../../packages/engine/src/types.ts'
import { airHockeyMeta } from './meta.ts'
import { H, MALLET_R, PUCK_R, RAIL, REACH_X, W } from './table.ts'

export const Phase = { Ready: 0, Play: 1, Goal: 2, Over: 3 } as const
export const MATCH_STEPS = 60 * 60
export const OVERTIME_STEPS = 30 * 60
export const FIRST_READY = 120
export const READY = 45
export const GOAL_PAUSE = 80
/** How long the puck may stay in one half before it goes to the other player. */
export const HOLD_STEPS = 7 * 60
export const HIT_STEPS = 12
export const MAX_HEAT = 6
/** Units a second. */
export const TOP_PUCK = 1500
export const TOP_MALLET = 1200
/** The puck comes to rest this far outside the table, in the goal. */
export const NET = 34

export interface Mallet {
  x: number; y: number; vx: number; vy: number
  /** Character number. Only ever read when drawing. */
  look: number
}

export interface Puck {
  x: number; y: number; vx: number; vy: number
  /** Hits since it was served. */
  heat: number
  /** Which half it is in, and for how many steps. */
  half: number; hold: number
  /** The last knock, for drawing and sound: where, how many steps ago (0 for none), how hard, and off what. */
  hitX: number; hitY: number; hitT: number; hard: number; rail: number
}

export interface State {
  tick: number
  rng: number
  phase: number
  phaseT: number
  clock: number
  overtime: number
  score0: number
  score1: number
  scorer: number
  /** Who the puck goes to next, and whether that is because the other one kept it too long. */
  to: number
  late: number
  puck: Puck
  mallets: [Mallet, Mallet]
}

const TOP = RAIL + MALLET_R
const BOTTOM = H - RAIL - MALLET_R
const LOOKS = airHockeyMeta.characters!.length

const malletFields = (left: number, right: number): readonly Field<Mallet>[] => [
  ['x', 'f32', left, right], ['y', 'f32', TOP, BOTTOM],
  ['vx', 'f32', -TOP_MALLET, TOP_MALLET], ['vy', 'f32', -TOP_MALLET, TOP_MALLET],
  ['look', 'u8', 0, LOOKS - 1],
]
const MALLET_FIELDS = [malletFields(TOP, REACH_X), malletFields(W - REACH_X, W - TOP)] as const

const PUCK_FIELDS: readonly Field<Puck>[] = [
  ['x', 'f32', -NET, W + NET], ['y', 'f32', RAIL + PUCK_R, H - RAIL - PUCK_R],
  ['vx', 'f32', -TOP_PUCK, TOP_PUCK], ['vy', 'f32', -TOP_PUCK, TOP_PUCK],
  ['heat', 'u8', 0, MAX_HEAT], ['half', 'u8', 0, 1], ['hold', 'u16', 0, HOLD_STEPS],
  ['hitX', 'f32', 0, W], ['hitY', 'f32', 0, H], ['hitT', 'u8', 0, HIT_STEPS],
  ['hard', 'f32', 0, 1], ['rail', 'u8', 0, 1],
]

const MATCH_FIELDS: readonly Field<Omit<State, 'puck' | 'mallets'>>[] = [
  ['tick', 'u32', 0, 0xffffffff], ['rng', 'u32', 0, 0xffffffff],
  ['phase', 'u8', 0, 3], ['phaseT', 'u8', 0, FIRST_READY],
  ['clock', 'u16', 0, MATCH_STEPS], ['overtime', 'u8', 0, 1],
  ['score0', 'u8', 0, 99], ['score1', 'u8', 0, 99], ['scorer', 'u8', 0, 1],
  ['to', 'u8', 0, 1], ['late', 'u8', 0, 1],
]

export const ENCODED_SIZE = sizeOf(MATCH_FIELDS) + sizeOf(PUCK_FIELDS) + 2 * sizeOf(MALLET_FIELDS[0])

export function encode(s: State): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(ENCODED_SIZE))
  let at = writeFields(view, 0, s, MATCH_FIELDS)
  at = writeFields(view, at, s.puck, PUCK_FIELDS)
  at = writeFields(view, at, s.mallets[0], MALLET_FIELDS[0])
  writeFields(view, at, s.mallets[1], MALLET_FIELDS[1])
  return view.buffer as ArrayBuffer
}

export function decode(data: ArrayBuffer): State {
  if (data.byteLength !== ENCODED_SIZE) throw new Error('air hockey: bad size')
  const view = new DataView(data)
  const s = blankState()
  let at = readFields(view, 0, s, MATCH_FIELDS)
  at = readFields(view, at, s.puck, PUCK_FIELDS)
  at = readFields(view, at, s.mallets[0], MALLET_FIELDS[0])
  readFields(view, at, s.mallets[1], MALLET_FIELDS[1])
  return s
}

const PUCK_FLOATS = floatsOf(PUCK_FIELDS)
const MALLET_FLOATS = [floatsOf(MALLET_FIELDS[0]), floatsOf(MALLET_FIELDS[1])] as const

export function settleState(s: State): void {
  settle(s.puck, PUCK_FLOATS)
  settle(s.mallets[0], MALLET_FLOATS[0])
  settle(s.mallets[1], MALLET_FLOATS[1])
}

export const blankState = (): State => ({
  tick: 0, rng: 0, phase: Phase.Ready, phaseT: FIRST_READY, clock: MATCH_STEPS, overtime: 0,
  score0: 0, score1: 0, scorer: 0, to: 0, late: 0,
  puck: { x: W / 2, y: H / 2, vx: 0, vy: 0, heat: 0, half: 0, hold: 0, hitX: 0, hitY: 0, hitT: 0, hard: 0, rail: 0 },
  mallets: [
    { x: 170, y: H / 2, vx: 0, vy: 0, look: 0 },
    { x: W - 170, y: H / 2, vx: 0, vy: 0, look: 0 },
  ],
})

export const cloneState = (s: State): State => ({
  ...s, puck: { ...s.puck }, mallets: [{ ...s.mallets[0] }, { ...s.mallets[1] }],
})

export const held = (s: State, side: Side) => s.mallets[side]
