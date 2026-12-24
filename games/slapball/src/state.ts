import type { Side } from '../../../packages/engine/src/types.ts'
import { slapballMeta } from './meta.ts'

// The floor sits high in the frame so touch buttons over the bottom corners hide nothing.
// x runs from -480 to 480 with 0 at the centre line, so mirroring a position is an exact
// sign flip and neither side gains anything from rounding. y points down.
export const HALF_W = 480
export const FLOOR = 364
export const GOAL_X = 408
export const BAR_Y = 164
export const BAR_RISE = 26
export const BAR_R = 5
export const NET_X = 462
export const BALL_R = 16
export const PLAYER_MAX_X = 384
/** Limit of what can be encoded; FEEL.top is the speed limit in play. */
export const MAX_BALL = 2000

/** How lively the game is. */
export const FEEL = {
  /** Launch speed multiplier. */
  hit: 1.15,
  /** Extra on a perfectly timed hit. */
  smash: 0.25,
  /** Extra per hit since kickoff, up to MAX_HEAT hits. */
  heat: 0.03,
  /** Share of speed kept in a bounce. */
  floor: 0.82,
  wall: 0.92,
  bar: 0.85,
  gravity: 1050,
  top: 1600,
  /** Steps the game holds still on a perfect hit. */
  freeze: 3,
  /** How hard a fast ball shoves whoever it hits. */
  shove: 0.25,
  /** Pixels of screen shake, drawing only. */
  shake: 6,
}
export const MAX_HEAT = 6
export const MAX_HAND = 45

export const LOOKS = slapballMeta.characters!.length

export const Phase = { Kickoff: 0, Play: 1, Goal: 2, Over: 3 } as const
export const MATCH_STEPS = 60 * 60
export const OVERTIME_STEPS = 30 * 60
export const FIRST_KICKOFF = 120
export const KICKOFF = 60
export const GOAL_PAUSE = 84
export const SWING_STEPS = 20
export const LAND_STEPS = 24
export const HIT_STEPS = 12

export interface Player {
  x: number; y: number; vx: number; vy: number
  /** Front and back hand, in world units; velocities are per step. */
  fx: number; fy: number; fvx: number; fvy: number
  bx: number; by: number; bvx: number; bvy: number
  landX: number
  /** Steps since landing, 0 when there is no dust to show. */
  landT: number
  landV: number
  ground: number
  /** Steps into the current swing, 0 when idle. */
  swing: number
  hit: number
  /** 1 when the current swing is a kick rather than a slap. */
  kick: number
  /** Steps during which this player's own parts ignore the ball after a hit. */
  cool: number
  prev: number
  /** Character number. Only ever read when drawing. */
  look: number
}

export interface Ball {
  x: number; y: number; vx: number; vy: number
  rot: number; spin: number
  /** Squash amount and the contact normal it acts along. */
  sq: number; sqx: number; sqy: number
  anchorX: number; anchorY: number; stuck: number
  hitX: number; hitY: number; hitT: number
  /** Hits since kickoff, and whether the last one was perfectly timed. */
  heat: number; smash: number
}

export interface State {
  tick: number
  rng: number
  phase: number
  phaseT: number
  freeze: number
  clock: number
  overtime: number
  score0: number
  score1: number
  scorer: number
  ball: Ball
  players: [Player, Player]
}

type Kind = 'f32' | 'u8' | 'u16' | 'u32'
type Field<T> = readonly [key: keyof T & string, kind: Kind, min: number, max: number]

const PLAYER_FIELDS: readonly Field<Player>[] = [
  ['x', 'f32', -PLAYER_MAX_X, PLAYER_MAX_X], ['y', 'f32', 0, FLOOR],
  ['vx', 'f32', -400, 400], ['vy', 'f32', -1000, 1000],
  ['fx', 'f32', -HALF_W, HALF_W], ['fy', 'f32', 0, FLOOR],
  ['fvx', 'f32', -MAX_HAND, MAX_HAND], ['fvy', 'f32', -MAX_HAND, MAX_HAND],
  ['bx', 'f32', -HALF_W, HALF_W], ['by', 'f32', 0, FLOOR],
  ['bvx', 'f32', -MAX_HAND, MAX_HAND], ['bvy', 'f32', -MAX_HAND, MAX_HAND],
  ['landX', 'f32', -PLAYER_MAX_X, PLAYER_MAX_X],
  ['landT', 'u8', 0, LAND_STEPS], ['landV', 'u8', 0, 255],
  ['ground', 'u8', 0, 1], ['swing', 'u8', 0, SWING_STEPS],
  ['hit', 'u8', 0, 1], ['kick', 'u8', 0, 1], ['cool', 'u8', 0, 16], ['prev', 'u8', 0, 15],
  ['look', 'u8', 0, LOOKS - 1],
]

const BALL_FIELDS: readonly Field<Ball>[] = [
  ['x', 'f32', -HALF_W, HALF_W], ['y', 'f32', 0, FLOOR],
  ['vx', 'f32', -MAX_BALL, MAX_BALL], ['vy', 'f32', -MAX_BALL, MAX_BALL],
  ['rot', 'f32', 0, 6.2832], ['spin', 'f32', -40, 40],
  ['sq', 'f32', 0, 1], ['sqx', 'f32', -1, 1], ['sqy', 'f32', -1, 1],
  ['anchorX', 'f32', -HALF_W, HALF_W], ['anchorY', 'f32', 0, FLOOR], ['stuck', 'u8', 0, 200],
  ['hitX', 'f32', -HALF_W, HALF_W], ['hitY', 'f32', 0, FLOOR], ['hitT', 'u8', 0, HIT_STEPS],
  ['heat', 'u8', 0, MAX_HEAT], ['smash', 'u8', 0, 1],
]

const MATCH_FIELDS: readonly Field<Omit<State, 'ball' | 'players'>>[] = [
  ['tick', 'u32', 0, 0xffffffff], ['rng', 'u32', 0, 0xffffffff],
  ['phase', 'u8', 0, 3], ['phaseT', 'u8', 0, FIRST_KICKOFF], ['freeze', 'u8', 0, 12],
  ['clock', 'u16', 0, MATCH_STEPS], ['overtime', 'u8', 0, 1],
  ['score0', 'u8', 0, 99], ['score1', 'u8', 0, 99], ['scorer', 'u8', 0, 1],
]

const BYTES: Record<Kind, number> = { f32: 4, u8: 1, u16: 2, u32: 4 }
const sizeOf = (fields: readonly Field<never>[] | readonly (readonly [string, Kind, number, number])[]) =>
  fields.reduce((n, f) => n + BYTES[f[1]], 0)

export const ENCODED_SIZE = sizeOf(MATCH_FIELDS) + sizeOf(BALL_FIELDS) + 2 * sizeOf(PLAYER_FIELDS)

function write<T>(view: DataView, at: number, obj: T, fields: readonly Field<T>[]): number {
  for (const [key, kind] of fields) {
    const v = obj[key] as number
    if (kind === 'f32') view.setFloat32(at, v)
    else if (kind === 'u8') view.setUint8(at, v)
    else if (kind === 'u16') view.setUint16(at, v)
    else view.setUint32(at, v)
    at += BYTES[kind]
  }
  return at
}

function read<T>(view: DataView, at: number, obj: T, fields: readonly Field<T>[]): number {
  for (const [key, kind, min, max] of fields) {
    const v = kind === 'f32' ? view.getFloat32(at)
      : kind === 'u8' ? view.getUint8(at)
      : kind === 'u16' ? view.getUint16(at)
      : view.getUint32(at)
    // Written so that NaN fails too.
    if (!(v >= min && v <= max)) throw new Error(`slapball: bad ${key}`)
    obj[key] = v as T[keyof T & string]
    at += BYTES[kind]
  }
  return at
}

export function encode(s: State): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(ENCODED_SIZE))
  let at = write(view, 0, s, MATCH_FIELDS)
  at = write(view, at, s.ball, BALL_FIELDS)
  at = write(view, at, s.players[0], PLAYER_FIELDS)
  write(view, at, s.players[1], PLAYER_FIELDS)
  return view.buffer as ArrayBuffer
}

export function decode(data: ArrayBuffer): State {
  if (data.byteLength !== ENCODED_SIZE) throw new Error('slapball: bad size')
  const view = new DataView(data)
  const s = blankState()
  let at = read(view, 0, s, MATCH_FIELDS)
  at = read(view, at, s.ball, BALL_FIELDS)
  at = read(view, at, s.players[0], PLAYER_FIELDS)
  read(view, at, s.players[1], PLAYER_FIELDS)
  return s
}

const PLAYER_FLOATS = PLAYER_FIELDS.filter((f) => f[1] === 'f32')
const BALL_FLOATS = BALL_FIELDS.filter((f) => f[1] === 'f32')

function settle<T>(obj: T, fields: readonly Field<T>[]): void {
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]!
    const v = obj[f[0]] as number
    obj[f[0]] = Math.fround(v < f[2] ? f[2] : v > f[3] ? f[3] : v) as T[keyof T & string]
  }
}

/** Clamps and rounds to Float32 after every step, so a decoded snapshot is bit-identical to
 *  the host's state and replaying from it cannot drift. */
export function settleState(s: State): void {
  settle(s.ball, BALL_FLOATS)
  settle(s.players[0], PLAYER_FLOATS)
  settle(s.players[1], PLAYER_FLOATS)
}

const blankPlayer = (): Player => ({
  x: 0, y: FLOOR, vx: 0, vy: 0, fx: 0, fy: 0, fvx: 0, fvy: 0, bx: 0, by: 0, bvx: 0, bvy: 0,
  landX: 0, landT: 0, landV: 0, ground: 1, swing: 0, hit: 0, kick: 0, cool: 0, prev: 0, look: 0,
})

export const blankState = (): State => ({
  tick: 0, rng: 0, phase: Phase.Kickoff, phaseT: FIRST_KICKOFF, freeze: 0, clock: MATCH_STEPS, overtime: 0,
  score0: 0, score1: 0, scorer: 0,
  ball: {
    x: 0, y: 0, vx: 0, vy: 0, rot: 0, spin: 0, sq: 0, sqx: 0, sqy: 1,
    anchorX: 0, anchorY: 0, stuck: 0, hitX: 0, hitY: 0, hitT: 0, heat: 0, smash: 0,
  },
  players: [blankPlayer(), blankPlayer()],
})

export const cloneState = (s: State): State => ({
  ...s, ball: { ...s.ball }, players: [{ ...s.players[0] }, { ...s.players[1] }],
})

/** 1 for the left player, -1 for the right: multiply x by it to get "towards the other goal". */
export const facing = (side: Side): 1 | -1 => (side === 0 ? 1 : -1)
