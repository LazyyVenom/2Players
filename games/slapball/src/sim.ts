import { BUTTON_MASK, Button, CHARACTER_SHIFT } from '../../../packages/engine/src/types.ts'
import type { Point, Hud, Input, Result } from '../../../packages/engine/src/types.ts'
import {
  BALL_R, BAR_R, BAR_RISE, BAR_Y, FEEL, FIRST_KICKOFF, FLOOR, GOAL_PAUSE, GOAL_X, HALF_W, HIT_STEPS, KICKOFF,
  LAND_STEPS, LOOKS, MATCH_STEPS, MAX_HEAT, MAX_HAND, NET_X, OVERTIME_STEPS, PLAYER_MAX_X, Phase, SWING_STEPS,
  blankState, settleState,
} from './state.ts'
import type { Ball, Player, State } from './state.ts'

const DT = 1 / 60
// Ball and hand can close at about 65 px a step; the thinnest obstacle is 42 px across.
const SUBSTEPS = 6
const H = DT / SUBSTEPS

export const RUN = 275
const RUN_ACCEL = 2600
const AIR_ACCEL = 1500
export const JUMP = 700
const JUMP_CUT = 320
const PLAYER_G = 2200

export const HEAD_X = 2
export const HEAD_Y = -76
export const HEAD_R = 19
export const BODY_TOP = -44
export const BODY_BOTTOM = -16
export const BODY_R = 16
export const HAND_R = 15
const SWING_REACH = 5
export const ARM_R = 8
/** Shoulder height, where both arms start. */
const SHOULDER_Y = -52
/** Slower than this, a ball behind a player running back is stepped over. */
const LOOSE = 260
/** A body stopping a ball faster than this counts as a block and shows a mark. */
const BLOCK = 500
const PLAYER_GAP = 46

export const FRONT_REST = [28, -118] as const
export const BACK_REST = [-15, -132] as const

/** Hand targets relative to the feet through a swing: step, front x, front y, back x, back y. */
const SWING_KEYS = [
  [0, 28, -118, -15, -132],
  [3, 6, -126, -36, -114],
  [5, 40, -118, 0, -134],
  [8, 64, -86, 46, -108],
  [11, 54, -42, 56, -72],
  [14, 48, -54, 34, -92],
  [20, 28, -118, -15, -132],
] as const
const POSE = new Float64Array((SWING_STEPS + 1) * 4)
for (let k = 0; k + 1 < SWING_KEYS.length; k++) {
  const a = SWING_KEYS[k]!
  const b = SWING_KEYS[k + 1]!
  for (let t = a[0]; t <= b[0]; t++) {
    const u = (t - a[0]) / (b[0] - a[0])
    for (let i = 0; i < 4; i++) POSE[t * 4 + i] = a[i + 1]! + (b[i + 1]! - a[i + 1]!) * u
  }
}

/** Kicking foot relative to the feet: step, x, y. */
const KICK_KEYS = [[0, 8, 0], [3, -24, -10], [6, 18, -6], [9, 46, -20], [12, 44, -34], [20, 8, 0]] as const
const FOOT_R = 14
const KICK_LIVE_FROM = 4
const KICK_LIVE_TO = 12
/** Below this height above the feet a ball is for the foot, above it for the hands. */
const KICK_HEIGHT = 56

export function kickFoot(t: number, axis: 1 | 2): number {
  for (let k = 0; k + 1 < KICK_KEYS.length; k++) {
    const a = KICK_KEYS[k]!
    const b = KICK_KEYS[k + 1]!
    if (t <= b[0]) return a[axis] + (b[axis] - a[axis]) * (t - a[0]) / (b[0] - a[0])
  }
  return KICK_KEYS[0][axis]
}

const SWING_LIVE_FROM = 3
const SWING_LIVE_TO = 13
/** Extra launch speed by swing step: best in the middle of the sweep. */
const TIMING = [0, 0, 0, 0.1, 0.3, 0.65, 1, 1, 0.85, 0.6, 0.4, 0.25, 0.15, 0.1]

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

// Scratch space, always written before it is read within a step.
const before = [new Float64Array(6), new Float64Array(6)] as const
const hit = { x: 0, y: 0, vx: 0, vy: 0, touched: false, nx: 0, strength: 0, sx: 0, sy: 0, launched: false, blocked: false, heat: 0, smash: false }

function nextRandom(s: State): number {
  let x = s.rng
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5
  s.rng = x >>> 0
  return s.rng / 4294967296
}

function kickoff(s: State, wait: number): void {
  s.phase = Phase.Kickoff
  s.phaseT = wait
  const b = s.ball
  b.x = 0; b.y = FLOOR - 235; b.vx = 0; b.vy = 0
  b.rot = 0; b.spin = 0; b.sq = 0; b.sqx = 0; b.sqy = 1
  b.anchorX = 0; b.anchorY = b.y; b.stuck = 0; b.hitT = 0; b.heat = 0; b.smash = 0
  s.freeze = 0
  for (let i = 0; i < 2; i++) {
    const p = s.players[i]!
    const f = i === 0 ? 1 : -1
    p.x = -210 * f; p.y = FLOOR; p.vx = 0; p.vy = 0
    p.fx = p.x + FRONT_REST[0] * f; p.fy = p.y + FRONT_REST[1]
    p.bx = p.x + BACK_REST[0] * f; p.by = p.y + BACK_REST[1]
    p.fvx = 0; p.fvy = 0; p.bvx = 0; p.bvy = 0
    p.landT = 0; p.ground = 1; p.swing = 0; p.hit = 0; p.kick = 0; p.cool = 0
  }
}

export function createState(seed: number): State {
  const s = blankState()
  s.rng = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995) >>> 0 || 1
  nextRandom(s)
  kickoff(s, FIRST_KICKOFF)
  settleState(s)
  return s
}

function movePlayer(p: Player, input: number, f: number, b: Ball): void {
  const dir = (input & Button.Right ? 1 : 0) - (input & Button.Left ? 1 : 0)
  const accel = (p.ground ? RUN_ACCEL : AIR_ACCEL) * DT
  p.vx += clamp(dir * RUN - p.vx, -accel, accel)

  if (p.landT > 0) p.landT = p.landT >= LAND_STEPS ? 0 : p.landT + 1
  if (p.ground && input & Button.Jump) {
    p.vy = -JUMP
    p.ground = 0
  } else if (!(input & Button.Jump) && p.vy < -JUMP_CUT) p.vy = -JUMP_CUT

  p.x = clamp(p.x + p.vx * DT, -PLAYER_MAX_X, PLAYER_MAX_X)
  if (!p.ground) {
    p.vy += PLAYER_G * DT
    p.y += p.vy * DT
    if (p.y >= FLOOR) {
      p.landT = 1; p.landX = p.x; p.landV = Math.round(clamp(p.vy / 3, 0, 255))
      p.y = FLOOR; p.vy = 0; p.ground = 1
    }
  }

  if (p.cool > 0) p.cool--
  if (p.swing > 0) {
    p.swing++
    if (p.swing > SWING_STEPS) p.swing = 0
  } else if (input & Button.Action && !(p.prev & Button.Action)) {
    p.swing = 1
    p.hit = 0
    const ahead = (b.x - p.x) * f
    p.kick = p.y - b.y < KICK_HEIGHT && ahead > -60 && ahead < 130 ? 1 : 0
  }
  p.prev = input
  moveHands(p, f)
}

function moveHands(p: Player, f: number): void {
  const slap = p.swing > 0 && !p.kick
  const k = slap ? p.swing * 4 : 0
  const fx = p.x + POSE[k]! * f - p.fx
  const fy = p.y + POSE[k + 1]! - p.fy
  const bx = p.x + POSE[k + 2]! * f - p.bx
  const by = p.y + POSE[k + 3]! - p.by
  if (slap && p.swing <= SWING_LIVE_TO) {
    p.fvx = fx * 0.8; p.fvy = fy * 0.8
    p.bvx = bx * 0.8; p.bvy = by * 0.8
  } else {
    // The back hand is on a looser spring so the two never move in lockstep.
    p.fvx = (p.fvx + fx * 0.26) * 0.66; p.fvy = (p.fvy + fy * 0.26) * 0.66
    p.bvx = (p.bvx + bx * 0.2) * 0.68; p.bvy = (p.bvy + by * 0.2) * 0.68
  }
  p.fvx = clamp(p.fvx, -MAX_HAND, MAX_HAND); p.fvy = clamp(p.fvy, -MAX_HAND, MAX_HAND)
  p.bvx = clamp(p.bvx, -MAX_HAND, MAX_HAND); p.bvy = clamp(p.bvy, -MAX_HAND, MAX_HAND)
  p.fx += p.fvx; p.fy += p.fvy
  p.bx += p.bvx; p.by += p.bvy
}

function separatePlayers(a: Player, b: Player): void {
  const dx = b.x - a.x
  const overlap = PLAYER_GAP - Math.abs(dx)
  if (overlap <= 0 || Math.abs(b.y - a.y) > 90) return
  const dir = dx < 0 ? -1 : 1
  const push = Math.min(overlap / 2, 4) * dir
  a.x = clamp(a.x - push, -PLAYER_MAX_X, PLAYER_MAX_X)
  b.x = clamp(b.x + push, -PLAYER_MAX_X, PLAYER_MAX_X)
  if ((b.vx - a.vx) * dir < 0) {
    const mean = (a.vx + b.vx) / 2
    a.vx = mean
    b.vx = mean
  }
}

function launch(p: Player, f: number, nx: number, ny: number): void {
  const t = Math.min(p.swing, TIMING.length - 1)
  const power = TIMING[t]!
  // Early contact lobs, late contact drives; jumping into it lifts, dropping onto it flattens.
  let lift = 1.25 - (t - SWING_LIVE_FROM) * 0.13 - (p.vy / JUMP) * 0.3
  if (hit.y > p.y - 50) lift = Math.max(lift, 0.55)
  const ux = Math.max(1 + nx * f * 0.3, 0.4)
  const uy = Math.max(lift - ny * 0.3, 0.05)
  const len = Math.sqrt(ux * ux + uy * uy)
  // Hits from your own goalmouth are weak, or standing there mashing Hit beats everyone.
  const own = p.x * f < -300
  const speed = (own ? 300 + 100 * power : 510 + 350 * power) + 0.5 * Math.max(0, p.vx * f) + 0.2 * Math.max(0, -hit.vx * f)
  send(p, f, ux / len, uy / len, speed, power, own)
}

function send(p: Player, f: number, ux: number, uy: number, base: number, power: number, own: boolean): void {
  const perfect = !own && FEEL.smash > 0 && power >= 0.85
  // None of the extras apply in your own goalmouth.
  const speed = own ? base : base * FEEL.hit * (1 + FEEL.heat * hit.heat) * (perfect ? 1 + FEEL.smash : 1)
  hit.smash = perfect
  hit.vx = ux * speed * f
  // Extra power goes forwards, or strong hits would only sail over the bar.
  hit.vy = -uy * base
  hit.touched = true
  hit.launched = true
  hit.strength = 1
  p.hit = 1
  p.cool = 6
}

/** Standing still chips the ball over the other player; running drives it low. */
function touchFoot(p: Player, f: number, x: number, y: number, u: number): void {
  if (!p.kick || p.hit || p.swing < KICK_LIVE_FROM || p.swing > KICK_LIVE_TO) return
  const t = p.swing - 1 + u
  const dx = hit.x - (x + kickFoot(t, 1) * f)
  const dy = hit.y - (y + kickFoot(t, 2) - 8)
  const reach = FOOT_R + BALL_R + SWING_REACH
  if (dx * dx + dy * dy >= reach * reach) return
  const run = clamp(p.vx * f / RUN, 0, 1)
  const uy = 1.35 - 0.85 * run
  const len = Math.sqrt(1 + uy * uy)
  const power = 1 - Math.min(1, Math.abs(t - 7.5) / 7)
  const own = p.x * f < -300
  const behind = (hit.x - x) * f < 12
  hit.nx = f; hit.sx = f; hit.sy = 0
  send(p, f, 1 / len, uy / len, (own ? 330 : 560) + (own ? 90 : 190) * power + 90 * run, power, own)
  // A ball scooped from behind needs longer to clear the player's own body.
  if (behind) p.cool = 16
}

/** Bounces the working ball off one circle moving at (cvx, cvy). */
function touchCircle(
  p: Player, f: number, cx: number, cy: number, r: number, cvx: number, cvy: number,
  bounce: number, minOut: number, isHand: boolean,
): void {
  const live = isHand && !p.kick && !p.hit && p.swing >= SWING_LIVE_FROM && p.swing <= SWING_LIVE_TO
  const reach = r + BALL_R + (live ? SWING_REACH : 0)
  const dx = hit.x - cx
  const dy = hit.y - cy
  const d2 = dx * dx + dy * dy
  if (d2 >= reach * reach) return
  const d = Math.sqrt(d2)
  let nx = d > 1e-6 ? dx / d : f
  let ny = d > 1e-6 ? dy / d : 0
  // Running back past a loose ball steps over it instead of dribbling it into your own goal.
  // Anything faster is blocked.
  if (!isHand && Math.abs(hit.vx) < LOOSE && nx * f < 0 && p.vx * f < -40 && p.vx * f < hit.vx * f) return
  hit.x += nx * (reach - d)
  hit.y += ny * (reach - d)
  if (isHand && !live) {
    // Palms are tilted forwards, so an idle bounce tends to go the right way.
    nx += f * 0.25
    const len = Math.sqrt(nx * nx + ny * ny)
    nx /= len
    ny /= len
  }
  const pace = Math.abs(hit.vx)
  if (!isHand && FEEL.shove && pace > 700) p.vx = clamp(p.vx + Math.sign(hit.vx) * (pace - 500) * FEEL.shove, -400, 400)
  if (!isHand && (hit.vx - cvx) * nx + (hit.vy - cvy) * ny < -BLOCK) hit.blocked = true
  hit.touched = true
  hit.nx = nx
  hit.sx = nx; hit.sy = ny
  if (live) {
    launch(p, f, nx, ny)
    return
  }
  const vn = (hit.vx - cvx) * nx + (hit.vy - cvy) * ny
  if (vn < 0) {
    hit.vx -= (1 + bounce) * vn * nx
    hit.vy -= (1 + bounce) * vn * ny
    hit.strength = Math.max(hit.strength, Math.min(1, -vn / 700))
  }
  const out = hit.vx * nx + hit.vy * ny
  if (out < minOut) {
    hit.vx += (minOut - out) * nx
    hit.vy += (minOut - out) * ny
  }
}

/** Works out what one player does to the ball, leaving the outcome in `hit`. */
function touchPlayer(p: Player, side: number, b: Ball, u: number): void {
  hit.x = b.x; hit.y = b.y; hit.vx = b.vx; hit.vy = b.vy
  hit.touched = false; hit.launched = false; hit.blocked = false; hit.strength = 0; hit.nx = 0
  hit.heat = b.heat; hit.smash = false
  if (p.cool > 0) return
  const f = side === 0 ? 1 : -1
  const o = before[side]!
  const x = o[0]! + (p.x - o[0]!) * u
  const y = o[1]! + (p.y - o[1]!) * u
  if (Math.abs(b.x - x) > 130 || b.y < y - 230) return

  touchFoot(p, f, x, y, u)
  if (hit.launched) return
  touchCircle(p, f, o[2]! + (p.fx - o[2]!) * u, o[3]! + (p.fy - o[3]!) * u, HAND_R,
    p.fvx * 60, p.fvy * 60, 0.75, 230, true)
  if (hit.launched) return
  touchCircle(p, f, o[4]! + (p.bx - o[4]!) * u, o[5]! + (p.by - o[5]!) * u, HAND_R,
    p.bvx * 60, p.bvy * 60, 0.75, 230, true)
  if (hit.launched) return
  // Halfway up each arm, so nothing slips between head and hands.
  const sy = y + SHOULDER_Y
  touchCircle(p, f, (x + o[2]! + (p.fx - o[2]!) * u) / 2, (sy + o[3]! + (p.fy - o[3]!) * u) / 2, ARM_R, p.vx, p.vy, 0.6, 0, false)
  touchCircle(p, f, (x + o[4]! + (p.bx - o[4]!) * u) / 2, (sy + o[5]! + (p.by - o[5]!) * u) / 2, ARM_R, p.vx, p.vy, 0.6, 0, false)
  touchCircle(p, f, x + HEAD_X * f, y + HEAD_Y, HEAD_R, p.vx, p.vy, 0.7, 160, false)
  touchCircle(p, f, x, clamp(hit.y, y + BODY_TOP, y + BODY_BOTTOM), BODY_R, p.vx, p.vy, 0.45, 0, false)
}

function squash(b: Ball, amount: number, nx: number, ny: number): void {
  if (amount <= b.sq || amount < 0.12) return
  b.sq = Math.min(1, amount)
  b.sqx = nx
  b.sqy = ny
}

function touchRoom(b: Ball): void {
  const side = b.x < 0 ? -1 : 1

  // The bar and the sloping top of the net, one straight tube back to the wall.
  const ax = GOAL_X
  const len = HALF_W - GOAL_X
  const along = clamp(((b.x * side - ax) * len - (b.y - BAR_Y) * BAR_RISE) / (len * len + BAR_RISE * BAR_RISE), 0, 1)
  const dx = b.x - (ax + len * along) * side
  const dy = b.y - (BAR_Y - BAR_RISE * along)
  const d2 = dx * dx + dy * dy
  const reach = BALL_R + BAR_R
  if (d2 < reach * reach) {
    const d = Math.sqrt(d2)
    const nx = d > 1e-6 ? dx / d : -side
    const ny = d > 1e-6 ? dy / d : 0
    const vn = b.vx * nx + b.vy * ny
    if (vn < 0) {
      b.vx -= (1 + FEEL.bar) * vn * nx
      b.vy -= (1 + FEEL.bar) * vn * ny
      squash(b, -vn / 700, nx, ny)
    }
    b.x += nx * (reach - d)
    b.y += ny * (reach - d)
  }

  const inNet = b.x * side + BALL_R - NET_X
  if (inNet > 0 && b.y > BAR_Y) {
    b.vx = (b.vx - side * inNet * 900 * H) * 0.96
    b.vy *= 0.985
  }
  const wall = HALF_W - BALL_R
  if (b.x * side > wall) {
    b.x = wall * side
    if (b.vx * side > 0) {
      squash(b, b.vx * side / 700, -side, 0)
      b.vx *= b.y > BAR_Y ? -0.1 : -FEEL.wall
    }
  }
  if (b.y < BALL_R) {
    b.y = BALL_R
    if (b.vy < 0) b.vy *= -FEEL.wall
  }
  if (b.y > FLOOR - BALL_R) {
    b.y = FLOOR - BALL_R
    if (b.vy > 0) {
      squash(b, b.vy / 800, 0, -1)
      b.vy = b.vy < 45 ? 0 : -b.vy * FEEL.floor
      if (b.vy < 0) b.vx *= 0.96
    }
    b.vx *= 0.9985
    b.spin = b.vx / BALL_R
  }
}

function moveBall(s: State): void {
  const b = s.ball
  if (b.hitT > 0) b.hitT = b.hitT >= HIT_STEPS ? 0 : b.hitT + 1
  b.sq = b.sq < 0.02 ? 0 : b.sq * 0.8

  for (let i = 1; i <= SUBSTEPS; i++) {
    b.vy += FEEL.gravity * H
    b.x += b.vx * H
    b.y += b.vy * H

    // Both players act on the same ball and their changes are added, so neither goes first.
    const u = i / SUBSTEPS
    touchPlayer(s.players[0], 0, b, u)
    const t0 = hit.touched, n0 = hit.nx, l0 = hit.launched, k0 = hit.strength, m0 = hit.smash, d0 = hit.blocked, sx0 = hit.sx, sy0 = hit.sy
    const x0 = hit.x - b.x, y0 = hit.y - b.y, vx0 = hit.vx - b.vx, vy0 = hit.vy - b.vy
    touchPlayer(s.players[1], 1, b, u)
    const t1 = hit.touched
    if (t0 || t1) {
      const launched = l0 || hit.launched
      if (launched) {
        b.hitX = b.x
        b.hitY = b.y
        b.hitT = 1
        b.heat = Math.min(MAX_HEAT, b.heat + 1)
        b.smash = m0 || hit.smash ? 1 : 0
        if (b.smash) s.freeze = FEEL.freeze
      } else if (d0 || hit.blocked) {
        b.hitX = b.x
        b.hitY = b.y
        b.hitT = 1
        b.smash = 0
      }
      if (k0 > hit.strength) squash(b, k0, sx0, sy0)
      else if (hit.strength > k0) squash(b, hit.strength, hit.sx, hit.sy)
      else squash(b, k0, 0, -1)
      b.x += x0 + (hit.x - b.x)
      b.y += y0 + (hit.y - b.y)
      b.vx += vx0 + (hit.vx - b.vx)
      b.vy += vy0 + (hit.vy - b.vy)
      // Pinched between two players: let it squirt out of the top.
      if (t0 && t1 && n0 * hit.nx < 0) b.vy = Math.min(b.vy, -430)
      const spin = b.vx / BALL_R
      b.spin = launched ? clamp(spin * 0.6, -40, 40) : clamp((b.spin + spin) / 2, -40, 40)
    }
    limitSpeed(b)
    touchRoom(b)
  }

  b.rot += b.spin * DT
  if (b.rot < 0) b.rot += Math.PI * 2
  if (b.rot >= Math.PI * 2) b.rot -= Math.PI * 2
}

function limitSpeed(b: Ball): void {
  const v2 = b.vx * b.vx + b.vy * b.vy
  if (v2 > FEEL.top * FEEL.top) {
    const k = FEEL.top / Math.sqrt(v2)
    b.vx *= k
    b.vy *= k
  }
}

/** A ball that hovers around one spot where it cannot just be walked up to gets popped free. */
function freeStuckBall(s: State): void {
  const b = s.ball
  const dx = b.x - b.anchorX
  const dy = b.y - b.anchorY
  const [p, q] = s.players
  const near = Math.min(Math.abs(p.x - b.x), Math.abs(q.x - b.x)) < 60
  const openFloor = b.y > FLOOR - BALL_R - 2 && !near
  if (dx * dx + dy * dy > 44 * 44 || openFloor) {
    b.anchorX = b.x
    b.anchorY = b.y
    b.stuck = 0
  } else if (++b.stuck >= 150) {
    b.vy = -640
    b.vx = b.x > 0 ? -170 : b.x < 0 ? 170 : 0
    b.stuck = 0
  }
}

function scoreGoal(s: State): void {
  const b = s.ball
  if (Math.abs(b.x) <= GOAL_X + BALL_R || b.y < BAR_Y) return
  s.scorer = b.x > 0 ? 0 : 1
  if (s.scorer === 0) s.score0 = Math.min(99, s.score0 + 1)
  else s.score1 = Math.min(99, s.score1 + 1)
  s.phase = Phase.Goal
  s.phaseT = GOAL_PAUSE
}

function lookOf(input: Input): number {
  const look = (input >>> CHARACTER_SHIFT) & 15
  return look < LOOKS ? look : 0
}

/** Once in, it stays in. */
function keepInNet(s: State): void {
  const b = s.ball
  const side = s.scorer === 0 ? 1 : -1
  const mouth = GOAL_X + BALL_R + 2
  if (b.x * side >= mouth) return
  b.x = mouth * side
  if (b.vx * side < 0) b.vx *= -0.2
}

export function step(s: State, inputs: readonly [Input, Input]): void {
  s.tick = (s.tick + 1) >>> 0
  if (s.freeze > 0) {
    s.freeze--
    return
  }
  const [p, q] = s.players
  for (let i = 0; i < 2; i++) {
    const a = s.players[i]!
    const o = before[i]!
    o[0] = a.x; o[1] = a.y; o[2] = a.fx; o[3] = a.fy; o[4] = a.bx; o[5] = a.by
  }
  const canMove = s.phase === Phase.Play || s.phase === Phase.Goal
  movePlayer(p, canMove ? inputs[0] & BUTTON_MASK : 0, 1, s.ball)
  movePlayer(q, canMove ? inputs[1] & BUTTON_MASK : 0, -1, s.ball)
  // Remembered even while frozen, so a button held through the countdown is not a fresh press.
  p.prev = inputs[0] & BUTTON_MASK
  q.prev = inputs[1] & BUTTON_MASK
  p.look = lookOf(inputs[0])
  q.look = lookOf(inputs[1])
  separatePlayers(p, q)

  if (s.phase === Phase.Kickoff) {
    if (--s.phaseT <= 0) {
      s.phase = Phase.Play
      s.phaseT = 0
      s.ball.vy = -(180 + 260 * nextRandom(s))
    }
  } else {
    moveBall(s)
    if (s.phase === Phase.Goal) keepInNet(s)
    if (s.phase === Phase.Play) {
      freeStuckBall(s)
      scoreGoal(s)
      if (s.phase === Phase.Play && --s.clock <= 0) endPeriod(s)
    } else if (s.phase === Phase.Goal && --s.phaseT <= 0) {
      if (s.overtime) s.phase = Phase.Over
      else kickoff(s, KICKOFF)
    }
  }
  settleState(s)
}

function endPeriod(s: State): void {
  s.clock = 0
  if (s.score0 !== s.score1 || s.overtime) {
    s.phase = Phase.Over
    s.phaseT = 0
    return
  }
  s.overtime = 1
  s.clock = OVERTIME_STEPS
  kickoff(s, FIRST_KICKOFF)
}

export function result(s: State): Result {
  if (s.phase !== Phase.Over) return null
  return { winner: s.score0 === s.score1 ? null : s.score0 > s.score1 ? 0 : 1 }
}

function banner(s: State): string | null {
  if (s.phase === Phase.Goal) return 'Goal!'
  if (s.phase === Phase.Over) return s.score0 === s.score1 ? 'Draw' : 'Full time'
  if (s.phase !== Phase.Kickoff) return null
  if (s.overtime) return 'Next goal wins'
  if (s.clock === MATCH_STEPS) return String(Math.max(1, Math.ceil(s.phaseT / 40)))
  return 'Ready'
}

/** Ends the countdown or the pause after a goal. */
export function skip(s: State): void {
  if (s.phase !== Phase.Kickoff && s.phase !== Phase.Goal) return
  s.phaseT = Math.min(s.phaseT, 1)
  s.freeze = 0
}

/** Just above each player's raised hands. */
export const heads = (s: State): [Point, Point] => [headOf(s.players[0]), headOf(s.players[1])]
const headOf = (p: Player): Point => ({ x: HALF_W + p.x, y: p.y - 160 })

export const hud = (s: State): Hud => ({
  score: [s.score0, s.score1],
  secondsLeft: Math.ceil(s.clock / 60),
  banner: banner(s),
  characters: [s.players[0].look, s.players[1].look],
})
