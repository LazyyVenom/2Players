import { INK, PAPER, ball as ballArt, shoe, torso } from './parts.ts'
import { CAST, MOODS } from './cast.ts'
import { goalFrame, hall } from './hall.ts'
import {
  BALL_R, BAR_RISE, BAR_Y, FEEL, FLOOR, GOAL_PAUSE, GOAL_X, HALF_W, HIT_STEPS, LAND_STEPS, NET_X, Phase,
} from './state.ts'
import { kickFoot } from './sim.ts'
import type { Ball, Player, State } from './state.ts'

interface Sprite { image: HTMLCanvasElement; x: number; y: number; w: number; h: number }

export interface Art {
  hall: Sprite
  goal: Sprite
  ball: Sprite
  /** By character, then mood. */
  heads: Sprite[][]
  /** By side, then character. */
  torsos: Sprite[][]
  hands: Sprite[]
  shoes: Sprite[]
}

async function raster(body: string, x: number, y: number, w: number, h: number, scale: number): Promise<Sprite> {
  const pw = Math.max(1, Math.ceil(w * scale))
  const ph = Math.max(1, Math.ceil(h * scale))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none">${body}</svg>`
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await img.decode()
  const image = document.createElement('canvas')
  image.width = pw
  image.height = ph
  image.getContext('2d')!.drawImage(img, 0, 0, pw, ph)
  return { image, x, y, w, h }
}

export async function loadArt(scale: number): Promise<Art> {
  const both = <T>(make: (side: 0 | 1) => T) => Promise.all([make(0), make(1)])
  const [hallS, goal, ball, heads, torsos, hands, shoes] = await Promise.all([
    raster(hall, 0, 0, 960, 480, scale),
    raster(goalFrame, -90, -250, 96, 264, scale),
    raster(ballArt, -18, -18, 36, 36, scale),
    Promise.all(CAST.map((who) => Promise.all(MOODS.map((m) => raster(who.head(m), -44, -50, 76, 84, scale))))),
    both((s) => Promise.all(CAST.map((who) => raster(torso(s, who.build), -24, -62, 48, 56, scale)))),
    Promise.all(CAST.map((who) => raster(who.hand, -24, -27, 46, 49, scale))),
    both((s) => raster(shoe(s), -10, -11, 27, 15, scale)),
  ])
  return { hall: hallS, goal, ball, heads, torsos, hands, shoes }
}

type Ctx = CanvasRenderingContext2D
const put = (c: Ctx, s: Sprite) => c.drawImage(s.image, s.x, s.y, s.w, s.h)

const FLOOR_MARK = '#3d6b99'

function floorMark(c: Ctx, x: number, height: number, w: number): void {
  const k = Math.max(0.35, 1 - height / 420)
  c.fillStyle = FLOOR_MARK
  c.beginPath()
  c.ellipse(x, FLOOR + 3, w * k, 4.5 * k, 0, 0, Math.PI * 2)
  c.fill()
}

function limb(c: Ctx, x0: number, y0: number, mx: number, my: number, x1: number, y1: number, colour: string, w: number): void {
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo(mx, my, x1, y1)
  c.strokeStyle = INK
  c.lineWidth = w + 5
  c.stroke()
  c.strokeStyle = colour
  c.lineWidth = w
  c.stroke()
}

function leg(c: Ctx, art: Art, side: number, look: number, hipX: number, footX: number, footY: number, tilt: number): void {
  limb(c, hipX, -17, (hipX + footX) / 2 + 5, (footY - 17) / 2 - 1, footX, footY - 6, CAST[look]!.skin, CAST[look]!.limb)
  c.save()
  c.translate(footX, footY)
  c.rotate(tilt)
  put(c, art.shoes[side]!)
  c.restore()
}

/** Drawn in the player's own frame: origin at the feet, facing right. */
function arm(
  c: Ctx, art: Art, look: number, shoulderX: number, hx: number, hy: number, vx: number, vy: number, bow: number,
  part: 'arm' | 'hand',
): void {
  const sy = -51
  const dx = hx - shoulderX
  const dy = hy - sy
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  // Bent least when the hand is far away.
  const bend = bow * Math.max(0.25, 1 - len / 110)
  const mx = shoulderX + dx * 0.45 - (dy / len) * bend
  const my = sy + dy * 0.45 + (dx / len) * bend
  const speed = Math.sqrt(vx * vx + vy * vy)
  if (part === 'arm' && speed > 9) {
    c.strokeStyle = PAPER
    c.lineCap = 'round'
    const k = Math.min(1.7, speed / 13)
    for (let i = -1; i <= 1; i++) {
      const ox = (-vy / speed) * i * 9
      const oy = (vx / speed) * i * 9
      c.lineWidth = i === 0 ? 5 : 3
      c.beginPath()
      c.moveTo(hx + ox - (vx / speed) * 14, hy + oy - (vy / speed) * 14)
      c.lineTo(hx + ox - vx * k * (i === 0 ? 1.9 : 1.4), hy + oy - vy * k * (i === 0 ? 1.9 : 1.4))
      c.stroke()
    }
  }
  if (part === 'arm') {
    limb(c, shoulderX, sy, mx, my, hx, hy, CAST[look]!.skin, CAST[look]!.limb)
    return
  }
  c.save()
  c.translate(hx, hy)
  c.rotate(Math.atan2(hx - mx, -(hy - my)))
  put(c, art.hands[look]!)
  c.restore()
}

function player(c: Ctx, p: Player, side: 0 | 1, s: State, art: Art): void {
  const f = side === 0 ? 1 : -1
  const look = p.look
  c.save()
  c.translate(p.x, p.y)
  c.scale(f, 1)
  const run = p.vx * f / 275
  const airborne = p.y < FLOOR - 1

  // Landing crouch, then a slow breath when standing about.
  const crouch = p.landT > 0 && p.landT < 9 ? (1 - p.landT / 9) * (p.landV / 255) * 9 : 0
  const breathe = Math.sin((s.tick + side * 37) / 19) * 0.7
  const lean = run * 0.11
  const drop = crouch + breathe

  const hands = {
    fx: (p.fx - p.x) * f, fy: p.fy - p.y + breathe, bx: (p.bx - p.x) * f, by: p.by - p.y - breathe,
  }
  const back = (part: 'arm' | 'hand') =>
    arm(c, art, look, -8 + lean * 45, hands.bx, hands.by, (p.bvx - p.vx / 60) * f, p.bvy - p.vy / 60, -13, part)
  const front = (part: 'arm' | 'hand') =>
    arm(c, art, look, 9 + lean * 45, hands.fx, hands.fy, (p.fvx - p.vx / 60) * f, p.fvy - p.vy / 60, 15, part)
  back('arm')
  back('hand')
  front('arm')

  if (p.swing > 0 && p.kick) {
    leg(c, art, side, look, -6, -8, airborne ? -6 : 0, 0)
    const fx = kickFoot(p.swing, 1), fy = kickFoot(p.swing, 2)
    if (p.swing > 4 && p.swing < 12) {
      c.strokeStyle = PAPER
      c.lineCap = 'round'
      c.lineWidth = 4
      c.beginPath()
      c.moveTo(kickFoot(p.swing - 3, 1), kickFoot(p.swing - 3, 2) - 2)
      c.lineTo(fx, fy - 2)
      c.stroke()
    }
    leg(c, art, side, look, 6, fx, fy, fy * 0.022)
  } else if (airborne) {
    const rising = p.vy < 0 ? 1 : 0.35
    leg(c, art, side, look, -6, -11 - rising * 4, -5 - rising * 3, 0.5 * rising)
    leg(c, art, side, look, 6, 9 + rising * 3, -4 - rising * 7, 0.15 + 0.35 * rising)
  } else {
    const stride = Math.min(1, Math.abs(run) * 1.3)
    const phase = p.x * f / 13
    const a = Math.sin(phase) * 14 * stride
    const la = Math.max(0, Math.cos(phase)) * 9 * stride
    const lb = Math.max(0, -Math.cos(phase)) * 9 * stride
    leg(c, art, side, look, -6, -7 * (1 - stride) - a, -lb, lb * 0.05)
    leg(c, art, side, look, 6, 8 * (1 - stride) + a, -la, la * 0.05)
  }

  c.save()
  c.translate(0, drop)
  c.rotate(lean)
  put(c, art.torsos[side]![look]!)
  const over = s.phase === Phase.Over
  const decided = over && s.score0 !== s.score1
  const happy = (s.phase === Phase.Goal && s.scorer === side) || (decided && (s.score0 > s.score1) === (side === 0))
  const sad = (s.phase === Phase.Goal || decided) && !happy
  const mood = happy || (p.swing > 2 && p.swing < 15) ? 1 : sad ? 2 : 0
  c.translate(2, -76 + drop * 0.4)
  c.rotate(sad ? 0.16 : happy ? -0.14 : -lean * 0.5)
  put(c, art.heads[look]![mood]!)
  c.restore()

  front('hand')
  c.restore()
}

function dust(c: Ctx, p: Player): void {
  if (p.landT === 0 || p.landV < 60) return
  const t = p.landT / LAND_STEPS
  c.fillStyle = PAPER
  c.strokeStyle = INK
  c.lineWidth = 1.8
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? 1 : -1
    const far = 14 + (i >> 1) * 9
    const r = (5.5 - (i >> 1) * 1.2) * (1 - t) * (0.6 + Math.min(1, t * 4) * 0.6)
    if (r < 0.7) continue
    c.beginPath()
    c.ellipse(p.landX + dir * far * (0.7 + t * 0.9), FLOOR - 3 - (i >> 1) * 3 * t - t * 5, r * 1.35, r, 0, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
}

function ballTrail(c: Ctx, b: Ball): void {
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  if (speed <= 560) return
  c.save()
  c.translate(b.x, b.y)
  const ux = b.vx / speed, uy = b.vy / speed
  const len = (speed - 480) * 0.11
  // Runs hot as a rally goes on.
  const hot = FEEL.heat > 0 && b.heat >= 3
  c.lineCap = 'butt'
  for (let i = -1; i <= 1; i++) {
    c.strokeStyle = !hot ? PAPER : i === 0 ? '#f4c20d' : '#d8392b'
    const k = i === 0 ? 1 : 0.62
    c.lineWidth = i === 0 ? 6 : 3
    c.beginPath()
    c.moveTo(-ux * 17 - uy * i * 10, -uy * 17 + ux * i * 10)
    c.lineTo(-ux * (17 + len * k) - uy * i * 10, -uy * (17 + len * k) + ux * i * 10)
    c.stroke()
  }
  c.restore()
}

function drawBall(c: Ctx, b: Ball, art: Art): void {
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  c.save()
  c.translate(b.x, b.y)
  let angle = 0, along = 1, across = 1
  if (b.sq > 0.08) {
    angle = Math.atan2(b.sqy, b.sqx)
    along = 1 - 0.34 * b.sq
    across = 1 + 0.24 * b.sq
  } else if (speed > 300) {
    angle = Math.atan2(b.vy, b.vx)
    along = 1 + (speed - 300) / 950 * 0.2
    across = 2 - along
  }
  c.rotate(angle)
  c.scale(along, across)
  c.rotate(b.rot - angle)
  put(c, art.ball)
  c.restore()
}

/** Slap mark: a ring of uneven ink ticks. */
function slapMark(c: Ctx, b: Ball): void {
  if (b.hitT === 0) return
  const t = b.hitT / HIT_STEPS
  const size = b.smash ? 1.9 : 1
  c.lineCap = 'butt'
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + 0.3
    const long = i % 3 === 0 ? 1.5 : 1
    const r0 = (20 + t * 22) * (b.smash ? 1.25 : 1)
    const r1 = r0 + 14 * long * (1 - t) * size
    c.strokeStyle = i % 2 ? (b.smash ? '#f4c20d' : PAPER) : INK
    c.lineWidth = 4.5 * (1 - t) + 0.8
    c.beginPath()
    c.moveTo(b.hitX + Math.cos(a) * r0, b.hitY + Math.sin(a) * r0)
    c.lineTo(b.hitX + Math.cos(a) * r1, b.hitY + Math.sin(a) * r1)
    c.stroke()
  }
}

const NET_COLS = 5
const NET_ROWS = 9

function drawNet(c: Ctx, s: State, side: 1 | -1): void {
  const b = s.ball
  const inside = b.x * side > GOAL_X && b.y > BAR_Y
  const push = inside ? Math.max(0, b.x * side + BALL_R - NET_X) : 0
  const scoredHere = s.phase === Phase.Goal && (s.scorer === 0) === (side === 1)
  const age = scoredHere ? GOAL_PAUSE - s.phaseT : 0
  const ripple = scoredHere ? Math.sin(age * 0.55) * 7 * Math.max(0, 1 - age / 60) : 0
  const depth = HALF_W - 6 - GOAL_X
  const nodeX = (i: number, j: number) => {
    const u = i / NET_COLS
    const y = nodeY(i, j)
    const dy = (y - b.y) / 46
    const bulge = push * 1.1 + ripple * (j % 2 ? 1 : 0.6)
    return (GOAL_X + depth * u + bulge * u * (inside ? 1 / (1 + dy * dy) : 0.5)) * side
  }
  const nodeY = (i: number, j: number) => {
    const u = i / NET_COLS
    const top = BAR_Y - BAR_RISE * u
    const sag = Math.sin(u * Math.PI) * 3 * (j / NET_ROWS)
    return top + (FLOOR - top) * (j / NET_ROWS) + sag - (j === NET_ROWS ? 3 * u : 0)
  }
  c.strokeStyle = PAPER
  c.lineWidth = 2
  c.lineJoin = 'round'
  c.beginPath()
  // Diagonal mesh reads as string; a square grid reads as a fence.
  for (let j = 0; j < NET_ROWS; j++) {
    for (let i = 0; i < NET_COLS; i++) {
      const down = (i + j) % 2 === 0
      c.moveTo(nodeX(i, down ? j : j + 1), nodeY(i, down ? j : j + 1))
      c.lineTo(nodeX(i + 1, down ? j + 1 : j), nodeY(i + 1, down ? j + 1 : j))
    }
  }
  for (let j = 0; j < NET_ROWS; j++) {
    c.moveTo(nodeX(NET_COLS, j), nodeY(NET_COLS, j))
    c.lineTo(nodeX(NET_COLS, j + 1), nodeY(NET_COLS, j + 1))
  }
  c.stroke()
}

const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function shake(c: Ctx, s: State): void {
  if (!FEEL.shake || calm) return
  const b = s.ball
  const hit = b.smash && b.hitT > 0 ? 1 - b.hitT / HIT_STEPS : 0
  const goal = s.phase === Phase.Goal ? Math.max(0, 1 - (GOAL_PAUSE - s.phaseT) / 24) : 0
  const k = Math.max(hit, goal * 1.4) * FEEL.shake
  // Scaled up a touch so the edges never show.
  if (k > 0.1) {
    c.translate(HALF_W, FLOOR / 2)
    c.scale(1 + k / 200, 1 + k / 200)
    c.translate(-HALF_W + Math.sin(s.tick * 2.3) * k, -FLOOR / 2 + Math.cos(s.tick * 3.1) * k * 0.7)
  }
}

const SCRAPS = ['#f4c20d', '#d8392b', PAPER, '#2b7a58']

/** Torn paper out of the goal that was scored in. */
function scraps(c: Ctx, s: State): void {
  if (!FEEL.shake || s.phase !== Phase.Goal) return
  const t = (GOAL_PAUSE - s.phaseT) / 60
  const side = s.scorer === 0 ? 1 : -1
  c.strokeStyle = INK
  c.lineWidth = 1.6
  for (let i = 0; i < 34; i++) {
    const a = (i * 0.7549) % 1, b = (i * 0.5698) % 1
    const x = (GOAL_X - 10 - (90 + a * 420) * t) * side
    const y = FLOOR - 70 - (260 + b * 420) * t + 520 * t * t
    if (y > FLOOR) continue
    c.save()
    c.translate(x, y)
    c.rotate(i + t * (4 + a * 9))
    c.fillStyle = SCRAPS[i % 4]!
    c.beginPath()
    c.rect(-6, -4, 9 + b * 5, 7)
    c.fill()
    c.stroke()
    c.restore()
  }
}

export function draw(c: Ctx, s: State, art: Art): void {
  shake(c, s)
  put(c, art.hall)
  c.save()
  c.translate(HALF_W, 0)
  const [p, q] = s.players
  const b = s.ball
  floorMark(c, p.x, FLOOR - p.y, 25)
  floorMark(c, q.x, FLOOR - q.y, 25)
  floorMark(c, b.x, FLOOR - b.y, 16)
  dust(c, p)
  dust(c, q)
  ballTrail(c, b)
  player(c, p, 0, s, art)
  player(c, q, 1, s, art)
  drawBall(c, b, art)
  for (const side of [-1, 1] as const) {
    drawNet(c, s, side)
    c.save()
    c.translate(HALF_W * side, FLOOR)
    c.scale(side, 1)
    put(c, art.goal)
    c.restore()
  }
  slapMark(c, b)
  scraps(c, s)
  c.restore()
}
