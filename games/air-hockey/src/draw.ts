import { raster } from '../../../packages/engine/src/raster.ts'
import type { Sprite } from '../../../packages/engine/src/raster.ts'
import type { Turn } from '../../../packages/engine/src/types.ts'
import { GREEN, INK, PAPER, RED, YELLOW } from '../../slapball/src/parts.ts'
import { portraits } from '../../slapball/src/portraits.ts'
import { mallet, puck, table } from './art.ts'
import { GOAL_PAUSE, HIT_STEPS, Phase } from './state.ts'
import type { Puck, State } from './state.ts'
import { H, MALLET_R, PUCK_R, RAIL, W } from './table.ts'

export interface Art {
  table: Sprite
  /** Cool, then hot. */
  pucks: [Sprite, Sprite]
  /** By side, then character. */
  mallets: Sprite[][]
}

export async function loadArt(scale: number): Promise<Art> {
  const round = (body: string, r: number) => raster(body, -r, -r, 2 * r, 2 * r, scale)
  const [top, cool, hot, ...mallets] = await Promise.all([
    raster(table, 0, 0, W, H, scale),
    round(puck(false), PUCK_R + 1),
    round(puck(true), PUCK_R + 1),
    ...([0, 1] as const).map((side) => Promise.all(portraits.map((p) => round(mallet(side, p), MALLET_R + 1)))),
  ])
  return { table: top as Sprite, pucks: [cool as Sprite, hot as Sprite], mallets: mallets as Sprite[][] }
}

type Ctx = CanvasRenderingContext2D
const HOT = 3
const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')

function put(c: Ctx, s: Sprite, x: number, y: number, turn: Turn, flip = 1): void {
  c.save()
  c.translate(x, y)
  // The table may be turned on screen. Faces stay upright.
  c.rotate((-turn * Math.PI) / 2)
  c.scale(flip, 1)
  c.drawImage(s.image, s.x, s.y, s.w, s.h)
  c.restore()
}

function stroke(c: Ctx, colour: string, width: number, x0: number, y0: number, x1: number, y1: number): void {
  c.strokeStyle = colour
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.stroke()
}

/** Three streaks behind a fast puck. */
function trail(c: Ctx, p: Puck): void {
  const v = Math.hypot(p.vx, p.vy)
  if (v < 380) return
  const ux = p.vx / v, uy = p.vy / v
  const long = Math.min(95, v * 0.075)
  for (const k of [-1, 0, 1]) {
    const x = p.x - uy * k * 12 - ux * 25, y = p.y + ux * k * 12 - uy * 25
    const l = long * (k ? 0.6 : 1)
    stroke(c, p.heat >= HOT ? (k ? RED : YELLOW) : '#fff', 5, x, y, x - ux * l, y - uy * l)
  }
}

function mark(c: Ctx, p: Puck): void {
  const t = p.hitT / HIT_STEPS
  const big = p.hard > 0.6
  const from = 10 + t * 26, to = from + (p.rail ? 9 : big ? 24 : 13) * (1 - t)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + 0.3
    const cos = Math.cos(a), sin = Math.sin(a)
    stroke(c, i % 2 ? (big ? YELLOW : PAPER) : INK, big ? 5 : 3.5, p.hitX + cos * from, p.hitY + sin * from, p.hitX + cos * to, p.hitY + sin * to)
  }
}

/** Bits of paper out of the goal. */
function scraps(c: Ctx, scorer: number, steps: number): void {
  const t = steps / 60
  const k = 1 - Math.exp(-t * 3)
  c.strokeStyle = INK
  c.lineWidth = 1.6
  for (let i = 0; i < 36; i++) {
    const a = (i * 0.7549) % 1, b = (i * 0.5698) % 1
    const out = 30 + (60 + a * 330) * k
    c.save()
    c.translate(scorer === 0 ? W - out : out, H / 2 + (b - 0.5) * 420 * k)
    c.rotate(i + t * (3 + a * 6))
    c.fillStyle = [YELLOW, RED, PAPER, GREEN][i % 4]!
    c.fillRect(-6, -4, 12, 8)
    c.strokeRect(-6, -4, 12, 8)
    c.restore()
  }
}

export function draw(c: Ctx, s: State, art: Art, turn: Turn): void {
  const { puck: p } = s
  const since = GOAL_PAUSE - s.phaseT
  const scored = s.phase === Phase.Goal
  c.save()
  if (!calm?.matches) {
    const shake = scored ? Math.max(0, 1 - since / 16) * 7 : p.hitT > 0 && p.hard > 0.6 && !p.rail ? (1 - p.hitT / HIT_STEPS) * 3 : 0
    c.translate(Math.sin(s.tick * 1.9) * shake, Math.cos(s.tick * 2.6) * shake)
  }
  c.lineCap = 'butt'
  c.drawImage(art.table.image, art.table.x, art.table.y, art.table.w, art.table.h)
  c.save()
  // In a goal the puck goes under the edge of the table.
  c.beginPath()
  c.rect(4, RAIL, W - 8, H - 2 * RAIL)
  c.clip()
  trail(c, p)
  put(c, art.pucks[p.heat >= HOT ? 1 : 0], p.x, p.y, turn)
  c.restore()
  s.mallets.forEach((m, side) => put(c, art.mallets[side]![m.look]!, m.x, m.y, turn, side === 0 ? 1 : -1))
  if (p.hitT > 0) mark(c, p)
  if (scored) scraps(c, s.scorer, since)
  c.restore()
}
