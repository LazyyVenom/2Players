import { CHARACTER_SHIFT, readDrag } from '../../../packages/engine/src/types.ts'
import type { Hud, Input, Point, Result, Side, Turn } from '../../../packages/engine/src/types.ts'
import { airHockeyMeta } from './meta.ts'
import {
  FIRST_READY, GOAL_PAUSE, HIT_STEPS, HOLD_STEPS, MATCH_STEPS, MAX_HEAT, NET, OVERTIME_STEPS, Phase, READY,
  TOP_MALLET, TOP_PUCK, blankState, settleState,
} from './state.ts'
import type { Mallet, Puck, State } from './state.ts'
import { GOAL, H, MALLET_R, PUCK_R, RAIL, W } from './table.ts'

const LOOKS = airHockeyMeta.characters!.length
/** Small enough that the fastest puck cannot pass through a mallet. */
const SUBSTEPS = 4
const DT = 1 / 60 / SUBSTEPS
/** Share of the way to the finger a mallet covers in one step. */
const FOLLOW = 0.5
const MALLET_BOUNCE = 0.82
const RAIL_BOUNCE = 0.92
/** Speed kept in each substep: the table is not quite free of friction. */
const GLIDE = 0.99905
/** Extra speed per hit in a rally. */
const HEAT = 0.02
const SERVE = 210
/** Knocks softer than this are neither seen nor heard. */
const SOFT = 140
/** In this strip neither mallet reaches the puck, so it never stops there. */
const NO_REACH = 14
const DRIFT = 70

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
/** Math.hypot may differ between browsers in the last digit. Math.sqrt may not. */
const length = (x: number, y: number) => Math.sqrt(x * x + y * y)

function random(s: State): number {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0
  return s.rng / 2 ** 32
}

export function createState(seed: number): State {
  const s = blankState()
  s.rng = seed >>> 0
  random(s)
  s.to = random(s) < 0.5 ? 0 : 1
  return s
}

function ready(s: State, to: number, late: number): void {
  s.phase = Phase.Ready
  s.phaseT = READY
  s.to = to
  s.late = late
  const p = s.puck
  p.x = W / 2
  p.y = H / 2
  p.vx = p.vy = p.heat = p.hold = p.hitT = 0
}

function serve(s: State): void {
  s.phase = Phase.Play
  s.late = 0
  s.puck.half = s.to
  s.puck.vx = s.to === 0 ? -SERVE : SERVE
  s.puck.vy = (random(s) - 0.5) * 260
}

function knock(p: Puck, x: number, y: number, speed: number, rail: 0 | 1): void {
  if (speed < SOFT) return
  // A rail right after a mallet would hide the better of the two.
  if (rail && p.hitT > 0 && p.hitT < 4) return
  p.hitX = x
  p.hitY = y
  p.hitT = 1
  p.hard = Math.min(1, speed / 1400)
  p.rail = rail
}

function aim(m: Mallet, side: Side, input: Input): void {
  const to = readDrag(input)
  m.vx = m.vy = 0
  if (!to) return
  const { left, right, top, bottom } = airHockeyMeta.drag!
  const x = side === 0 ? clamp(to.x * W, left, right) : clamp(to.x * W, W - right, W - left)
  let vx = (x - m.x) * 60 * FOLLOW
  let vy = (clamp(to.y * H, top, bottom) - m.y) * 60 * FOLLOW
  const v = length(vx, vy)
  if (v > TOP_MALLET) {
    vx *= TOP_MALLET / v
    vy *= TOP_MALLET / v
  }
  m.vx = vx
  m.vy = vy
}

function strike(p: Puck, m: Mallet): void {
  let dx = p.x - m.x, dy = p.y - m.y
  let d = length(dx, dy)
  if (d >= MALLET_R + PUCK_R) return
  if (d < 0.01) {
    dx = p.x < W / 2 ? 1 : -1
    dy = 0
    d = 1
  }
  const nx = dx / d, ny = dy / d
  p.x = m.x + nx * (MALLET_R + PUCK_R)
  p.y = m.y + ny * (MALLET_R + PUCK_R)
  const into = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny
  if (into >= 0) return
  p.vx -= (1 + MALLET_BOUNCE) * into * nx
  p.vy -= (1 + MALLET_BOUNCE) * into * ny
  if (into < -SOFT) {
    p.heat = Math.min(MAX_HEAT, p.heat + 1)
    p.vx *= 1 + p.heat * HEAT
    p.vy *= 1 + p.heat * HEAT
  }
  knock(p, m.x + nx * MALLET_R, m.y + ny * MALLET_R, -into, 0)
}

function rails(p: Puck): void {
  const top = RAIL + PUCK_R, bottom = H - RAIL - PUCK_R
  if (p.y < top || p.y > bottom) {
    const up = p.y < top
    p.y = up ? top : bottom
    if (up ? p.vy < 0 : p.vy > 0) {
      knock(p, p.x, up ? RAIL : H - RAIL, Math.abs(p.vy), 1)
      p.vy *= -RAIL_BOUNCE
    }
  }
  const left = p.x < W / 2
  const inside = left ? p.x < RAIL : p.x > W - RAIL
  if (inside) {
    // Past the edge of the table the puck can only be in a goal, between its two posts.
    const from = H / 2 - GOAL + PUCK_R, to = H / 2 + GOAL - PUCK_R
    if (p.y < from || p.y > to) {
      p.y = clamp(p.y, from, to)
      p.vy *= -0.5
    }
    return
  }
  if (Math.abs(p.y - H / 2) < GOAL - PUCK_R * 0.6) return
  const end = left ? RAIL + PUCK_R : W - RAIL - PUCK_R
  if (left ? p.x >= end : p.x <= end) return
  p.x = end
  if (left ? p.vx < 0 : p.vx > 0) {
    knock(p, left ? RAIL : W - RAIL, p.y, Math.abs(p.vx), 1)
    p.vx *= -RAIL_BOUNCE
  }
}

/** A puck held against a rail does not give way, so the mallet has to. */
function giveWay(p: Puck, m: Mallet): void {
  const dx = p.x - m.x, dy = p.y - m.y
  const d = length(dx, dy)
  if (d >= MALLET_R + PUCK_R || d < 0.01) return
  const k = (MALLET_R + PUCK_R - d) / d
  m.x -= dx * k
  m.y -= dy * k
}

function movePuck(s: State): void {
  const p = s.puck
  p.x = clamp(p.x + p.vx * DT, -NET, W + NET)
  p.y += p.vy * DT
  p.vx *= GLIDE
  p.vy *= GLIDE
  if (s.phase === Phase.Play) {
    strike(p, s.mallets[0])
    strike(p, s.mallets[1])
  }
  rails(p)
  if (s.phase === Phase.Play) {
    giveWay(p, s.mallets[0])
    giveWay(p, s.mallets[1])
    if (Math.abs(p.x - W / 2) < NO_REACH && Math.abs(p.vx) < DRIFT) p.vx = p.vx < 0 || (p.vx === 0 && s.to === 0) ? -DRIFT : DRIFT
  }
  const v = length(p.vx, p.vy)
  if (v > TOP_PUCK) {
    p.vx *= TOP_PUCK / v
    p.vy *= TOP_PUCK / v
  }
}

function score(s: State): void {
  const { x } = s.puck
  if (x > 0 && x < W) return
  const scorer = x >= W ? 0 : 1
  if (scorer === 0) s.score0 = Math.min(99, s.score0 + 1)
  else s.score1 = Math.min(99, s.score1 + 1)
  s.scorer = scorer
  s.phase = s.overtime ? Phase.Over : Phase.Goal
  s.phaseT = GOAL_PAUSE
}

function time(s: State): void {
  const p = s.puck
  const half = p.x < W / 2 ? 0 : 1
  if (half !== p.half) {
    p.half = half
    p.hold = 0
  } else if (++p.hold >= HOLD_STEPS) return ready(s, 1 - half, 1)

  if (--s.clock > 0) return
  if (s.score0 !== s.score1 || s.overtime) {
    s.phase = Phase.Over
    s.phaseT = 0
  } else {
    s.overtime = 1
    s.clock = OVERTIME_STEPS
  }
}

export function step(s: State, inputs: readonly [Input, Input]): void {
  if (s.phase === Phase.Over) return
  s.tick = (s.tick + 1) >>> 0
  const p = s.puck
  if (p.hitT > 0 && ++p.hitT > HIT_STEPS) p.hitT = 0

  for (const side of [0, 1] as const) {
    const m = s.mallets[side]
    const look = (inputs[side] >>> CHARACTER_SHIFT) & 15
    m.look = look < LOOKS ? look : 0
    aim(m, side, inputs[side])
  }
  if (s.phase !== Phase.Play && --s.phaseT <= 0) {
    if (s.phase === Phase.Goal) ready(s, 1 - s.scorer, 0)
    else serve(s)
  }
  for (let i = 0; i < SUBSTEPS; i++) {
    for (const m of s.mallets) {
      m.x += m.vx * DT
      m.y += m.vy * DT
    }
    movePuck(s)
    if (s.phase === Phase.Play) score(s)
  }
  if (s.phase === Phase.Play) time(s)
  settleState(s)
}

export function hud(s: State): Hud {
  let banner: string | null = null
  if (s.phase === Phase.Goal) banner = 'Goal!'
  else if (s.phase === Phase.Ready) {
    const first = s.clock === MATCH_STEPS && !s.late && s.score0 + s.score1 === 0
    banner = first ? String(Math.max(1, Math.ceil(s.phaseT / (FIRST_READY / 3)))) : s.late ? 'Too slow' : 'Ready'
  } else if (s.phase === Phase.Play && s.overtime && s.clock > OVERTIME_STEPS - 90) banner = 'Next goal wins'
  return {
    score: [s.score0, s.score1],
    secondsLeft: Math.ceil(s.clock / 60),
    banner,
    characters: [s.mallets[0].look, s.mallets[1].look],
  }
}

export function result(s: State): Result {
  if (s.phase !== Phase.Over) return null
  return { winner: s.score0 === s.score1 ? null : s.score0 > s.score1 ? 0 : 1 }
}

export function skip(s: State): void {
  if (s.phase === Phase.Ready || s.phase === Phase.Goal) s.phaseT = Math.min(s.phaseT, 1)
}

/** Just above each mallet, whichever way up the table is. */
export function heads(s: State, turn: Turn): [Point, Point] {
  const up = MALLET_R + 8
  const at = ({ x, y }: Mallet): Point => (turn === 0 ? { x, y: y - up } : { x: x - turn * up, y })
  return [at(s.mallets[0]), at(s.mallets[1])]
}
