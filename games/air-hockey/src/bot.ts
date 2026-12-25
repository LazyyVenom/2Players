import { packDrag } from '../../../packages/engine/src/types.ts'
import type { Input, Side } from '../../../packages/engine/src/types.ts'
import { Phase } from './state.ts'
import type { State } from './state.ts'
import { H, PUCK_R, RAIL, W } from './table.ts'

const MID = H / 2
const TOP = RAIL + PUCK_R
const BOTTOM = H - RAIL - PUCK_R
/** Units a second. A person's mallet can go faster than any of these. */
const STRIKE = 850
const HURRY = 520
const GUARD = 400
const STROLL = 300
/** The puck is seen this many steps late. */
const LATE = 7
const SEEN_AT = LATE / 60
const HOME = 125

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** Where the puck will be up the table after t seconds, bounces included. */
function ahead(y: number, vy: number, t: number): number {
  const span = BOTTOM - TOP
  const d = (((y + vy * t - TOP) % (2 * span)) + 2 * span) % (2 * span)
  return TOP + (d > span ? 2 * span - d : d)
}

export function createBot(seed: number): (s: State, side: Side) => Input {
  let rng = (seed ^ 0x9e3779b9) >>> 0
  const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32
  let near = false
  let goalY = MID
  let slip = 0
  const seen: { x: number; y: number; vx: number; vy: number }[] = []

  return (s, side) => {
    const m = s.mallets[side]
    // Everything is mirrored, so the bot always believes it is on the left.
    const f = side === 0 ? 1 : -1
    const flip = (x: number) => (side === 0 ? x : W - x)
    seen.push({ x: flip(s.puck.x), y: s.puck.y, vx: s.puck.vx * f, vy: s.puck.vy })
    const p = seen.length > LATE ? seen.shift()! : seen[0]!
    if (s.phase !== Phase.Play) seen.length = 0
    const x = flip(m.x)

    // A fresh idea each time the puck comes over: straight at the goal, or off a rail.
    const over = p.x < W / 2
    if (over !== near) {
      near = over
      const r = random()
      goalY = r < 0.25 ? -MID + 90 * random() : r < 0.5 ? H + MID - 90 * random() : MID + (random() - 0.5) * 150
      slip = (random() - 0.5) * 210
    }

    let toX = HOME, toY = MID + (p.y - MID) * 0.4, top = STROLL
    if (s.phase === Phase.Play && over) {
      top = HURRY
      if (p.x < x + 6) {
        // Behind us: go round it, back towards the goal.
        toX = p.x - 80
        toY = p.y + (Math.abs(p.y - m.y) < 58 ? (m.y < MID ? 80 : -80) : 0)
      } else if (p.vx > -330) {
        const px = p.x + p.vx * SEEN_AT, py = ahead(p.y, p.vy, SEEN_AT)
        let ux = W - RAIL - px, uy = goalY - py
        const far = Math.sqrt(ux * ux + uy * uy)
        ux /= far
        uy /= far
        const wx = px - x, wy = py - m.y
        // Get behind the puck first, then go through it.
        if (ux * wx + uy * wy > 0.9 * Math.sqrt(wx * wx + wy * wy)) {
          top = STRIKE
          toX = px + ux * 40
          toY = py + uy * 40
        } else {
          toX = px - ux * 90
          toY = py - uy * 90
        }
      } else {
        top = GUARD
        toY = ahead(p.y, p.vy, clamp((p.x - HOME) / -p.vx, 0, 0.7)) + slip * 0.6
      }
    } else if (s.phase === Phase.Play && p.vx < -200) {
      top = GUARD
      toY = MID + (ahead(p.y, p.vy, clamp((p.x - HOME) / -p.vx, 0, 1.2)) - MID) * 0.75 + slip
    }

    // A mallet covers half the way to its target each step, so its distance sets the speed.
    const dx = toX - x, dy = toY - m.y
    const d = Math.sqrt(dx * dx + dy * dy)
    const k = Math.min(1, top / 30 / (d || 1))
    return packDrag(clamp(flip(x + dx * k) / W, 0, 1), clamp((m.y + dy * k) / H, 0, 1))
  }
}
