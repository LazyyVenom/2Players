import { raster } from '../../../packages/engine/src/raster.ts'
import type { Sprite } from '../../../packages/engine/src/raster.ts'
import type { Point, Side, Turn } from '../../../packages/engine/src/types.ts'
import { portraits } from '../../slapball/src/portraits.ts'
import { INK, PAPER, RED, YELLOW, otherCar, raceCar } from './cars.ts'
import { streetRaceMeta } from './meta.ts'
import { FINISH, HALF_ROAD, SLICE, curveAt, heightAt, road } from './road.ts'
import { fade, sky, thing } from './scene.ts'
import { fontReady, text } from './text.ts'
import { METRE } from './sim.ts'
import { CAR_W, EDGE, NOTE_STEPS, Note, Phase, START_Z, TOP } from './state.ts'
import type { Car, State } from './state.ts'
import { trafficFor, whereIs } from './traffic.ts'

export interface Art { riders: Sprite[] }

export async function loadArt(scale: number): Promise<Art> {
  const rider = (p: string) => raster(p.replace('<svg ', '<svg width="150" height="150" '), 0, 0, 150, 150, scale)
  await fontReady()
  return { riders: await Promise.all(portraits.map(rider)) }
}

type Ctx = CanvasRenderingContext2D
const { width: W, height: H } = streetRaceMeta
const HORIZON = 221
/** Slices drawn ahead. */
const SEE = 220
const EYE = 1130
/** Screen units per road unit at a distance of one. */
const LENS = 0.43 * 1.68 * H
const FOLLOW = 0.86
const COLOURS = [RED, YELLOW] as const
const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')

/** How far the road has turned by each slice, for the skyline. */
const turned: number[] = []
let sum = 0
for (const s of road) turned.push((sum += s.curve * SLICE * 0.000022))

// Where each slice is on screen, reused for every picture.
const X = new Float64Array(SEE + 1), Y = new Float64Array(SEE + 1), K = new Float64Array(SEE + 1), CLIP = new Float64Array(SEE + 1)

/** Part of the road, from slice `from` to slice `to` in one piece. */
function band(g: Ctx, colour: string, from: number, to: number, off: number, wide: number): void {
  g.fillStyle = colour
  g.beginPath()
  for (let n = from; n <= to; n++) g.lineTo(X[n]! + (off - wide) * HALF_ROAD * K[n]!, Y[n]!)
  for (let n = to; n >= from; n--) g.lineTo(X[n]! + (off + wide) * HALF_ROAD * K[n]!, Y[n]!)
  g.fill()
}

const drawn = (n: number) => n > 1 && n <= SEE && Y[n]! < CLIP[n]!

const cameraX = (me: Car) => me.x * HALF_ROAD * FOLLOW
/** A place on the road beside or ahead of the car, once the slices are laid out. */
function place(z: number, x: number, from: number): { n: number; x: number; y: number; k: number } | null {
  const f = z / SLICE - from, n = Math.floor(f), t = f - n
  if (n < 2 || n >= SEE) return null
  const mix = (a: number, b: number) => a + (b - a) * t
  return { n, k: 1 / mix(1 / K[n]!, 1 / K[n + 1]!), x: mix(X[n]! + x * HALF_ROAD * K[n]!, X[n + 1]! + x * HALF_ROAD * K[n + 1]!), y: mix(Y[n]!, Y[n + 1]!) }
}

const pose = (c: Car, art: Art, wobble: number) => ({
  lean: c.slide * -0.09 - c.steer * 0.02 + wobble,
  turn: c.steer * 1.1 + c.slide * 2.4,
  nitro: c.nitro === 1, brake: c.brake === 1, rider: art.riders[c.look]!,
})

export function draw(g: Ctx, s: State, art: Art, _turn: Turn, side: Side): void {
  const me = s.cars[side], them = s.cars[side === 0 ? 1 : 0]
  const lively = !calm?.matches
  const { a: pixels, f: origin } = g.getTransform()
  // Slices that end between two pixels would leave thin lines across the road.
  const snap = (y: number) => (Math.round(y * pixels + origin) - origin) / pixels
  g.save()
  if (lively) {
    const shake = me.note === Note.Crash && me.noteT ? Math.max(0, 1 - me.noteT / 22) * 9 : me.bump ? Math.max(0, 1 - me.bump / 14) * 4 : 0
    g.translate(Math.round(Math.sin(s.tick * 2.1) * shake * pixels) / pixels, Math.round(Math.cos(s.tick * 2.9) * shake * pixels) / pixels)
  }
  const pos = me.z - START_Z, base = Math.floor(pos / SLICE), part = pos / SLICE - base
  sky(g, W, H, HORIZON, turned[Math.min(road.length - 1, Math.floor(me.z / SLICE))]!)

  const lens = LENS * (me.nitro && lively ? 0.94 : 1)
  const eyeX = cameraX(me), eyeY = heightAt(me.z) + EYE
  let x = 0, dx = -road[base]!.curve * part, clip = H + 40
  for (let n = 0; n <= SEE; n++) {
    const i = Math.min(road.length - 1, base + n), here = road[i]!
    const k = lens / Math.max(1, (n - part) * SLICE)
    X[n] = W / 2 + (x - eyeX) * k
    Y[n] = snap(HORIZON + (eyeY - here.y) * k)
    K[n] = k
    CLIP[n] = clip
    x += dx
    dx += here.curve
    if (n > 1 && Y[n]! < clip) clip = Y[n]!
  }
  // Slices that look the same are painted in one go, which is far quicker than one by one.
  const stripe = (n: number) => Math.floor(Math.min(road.length - 1, base + n) / 3)
  for (let n = 2; n <= SEE; n++) {
    if (!drawn(n)) continue
    const start = n, same = stripe(n), odd = same % 2 === 0, far = n / SEE
    while (drawn(n + 1) && stripe(n + 1) === same) n++
    g.fillStyle = fade(odd ? '#4f5f58' : '#485850', far)
    g.fillRect(-20, Y[n]!, W + 40, Math.min(CLIP[start]!, Y[start - 1]!) - Y[n]!)
    band(g, fade('#a9a39a', far), start - 1, n, 0, 1.22)
    band(g, fade(odd ? PAPER : RED, far), start - 1, n, 0, 1.07)
    band(g, fade(odd ? '#474d5e' : '#434959', far), start - 1, n, 0, 1)
    if (odd) for (const lane of [-1 / 3, 1 / 3]) band(g, fade(PAPER, far), start - 1, n, lane, 0.018)
  }
  for (let i = Math.max(FINISH / SLICE, base + 2); i < FINISH / SLICE + 5 && i <= base + SEE; i++) {
    if (drawn(i - base)) for (let q = 0; q < 12; q++) if ((q + i) % 2) band(g, PAPER, i - base - 1, i - base, q / 6 - 0.917, 1 / 12)
  }

  const from = pos / SLICE - part
  const cars: { n: number; paint: () => void }[] = []
  for (const t of trafficFor(s.seed)) {
    const z = whereIs(t, s.clock)
    const p = z > me.z - 500 ? place(z, t.x, from) : null
    if (p) cars.push({ n: p.n, paint: () => otherCar(g, p.x, p.y, CAR_W * HALF_ROAD * p.k, fade(t.colour, p.n / SEE), t.van) })
  }
  const rival = them.z > me.z - 700 ? place(them.z, them.x, from) : null
  if (rival) cars.push({ n: rival.n, paint: () => {
    const wide = CAR_W * HALF_ROAD * rival.k
    raceCar(g, rival.x, rival.y, wide, COLOURS[side === 0 ? 1 : 0], pose(them, art, 0))
    // An arrow while they are small, so they are easy to find in traffic.
    if (wide > 60) return
    const top = rival.y - wide - 8
    g.beginPath()
    g.moveTo(rival.x, top)
    g.lineTo(rival.x - 9, top - 13)
    g.lineTo(rival.x + 9, top - 13)
    g.closePath()
    g.fillStyle = COLOURS[side === 0 ? 1 : 0]
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = INK
    g.stroke()
  } })
  const mine = () => {
    const k = lens / START_Z, wide = CAR_W * HALF_ROAD * k, at = W / 2 + (me.x * HALF_ROAD - eyeX) * k
    const y = HORIZON + EYE * k - (lively ? Math.abs(Math.sin(s.tick * 1.3)) * (me.v / TOP) * 1.5 : 0)
    const dust = Math.abs(me.x) > 1.02 && me.v > 500
    if (dust || Math.abs(me.slide) > 0.4) for (let i = 0; i < 7; i++) {
      g.fillStyle = dust ? '#8c8576' : '#d9d5cb'
      g.beginPath()
      g.arc(at + (i % 2 ? 1 : -1) * wide * (0.4 + Math.random() * 0.2) - me.slide * wide * 0.2, y + Math.random() * 5, wide * (0.05 + Math.random() * 0.09), 0, 7)
      g.fill()
    }
    raceCar(g, at, y, wide, COLOURS[side], pose(me, art, me.hurt ? Math.sin(me.hurt * 30) * 0.12 : 0))
  }
  // Only a car really behind ours is drawn over it.
  const ours = Math.floor(START_Z / SLICE + part)
  cars.push({ n: ours - (rival && them.z < me.z && rival.n === ours ? 0 : 0.5), paint: mine })
  cars.sort((a, b) => b.n - a.n)
  let next = 0
  for (let n = SEE - 1; n > 0; n--) {
    const { things } = road[Math.min(road.length - 1, base + n)]!
    // Only what stands behind the top of a hill is cut off by it.
    const hidden = CLIP[n]! < H && Y[n]! >= CLIP[n]!
    const due = next < cars.length && cars[next]!.n >= n
    if (!things.length && !due) continue
    if (hidden) {
      g.save()
      g.beginPath()
      g.rect(-20, -20, W + 40, CLIP[n]! + 20)
      g.clip()
    }
    if (n > 1) for (const t of things) thing(g, t, X[n]! + t.side * t.off * HALF_ROAD * K[n]!, Y[n]!, K[n]!, n / SEE)
    while (next < cars.length && cars[next]!.n >= n) cars[next++]!.paint()
    if (hidden) g.restore()
  }
  if (lively && me.v > TOP * 0.93) wind(g, me.nitro === 1)
  g.restore()
  dash(g, s, me, them, side)
}

function wind(g: Ctx, hard: boolean): void {
  g.strokeStyle = 'rgb(255 255 255 / 0.5)'
  g.lineWidth = 2
  g.beginPath()
  for (let i = 0; i < (hard ? 24 : 8); i++) {
    const a = Math.random() * 6.283, from = 0.52 + Math.random() * 0.2, to = from + (hard ? 0.2 : 0.1)
    g.moveTo(W / 2 + Math.cos(a) * W * from, HORIZON + Math.sin(a) * H * from * 1.2)
    g.lineTo(W / 2 + Math.cos(a) * W * to, HORIZON + Math.sin(a) * H * to * 1.2)
  }
  g.stroke()
}

/** Kept clear of the scoreboard above and the thumbs below, which lie over the picture on a phone. */
function dash(g: Ctx, s: State, me: Car, them: Car, side: Side): void {
  const left = 270, right = W - 270, y = 74
  if (s.phase !== Phase.Ready) {
    g.fillStyle = INK
    g.fillRect(left - 3, y - 4, right - left + 6, 8)
    for (const [c, colour] of [[them, COLOURS[side === 0 ? 1 : 0]], [me, COLOURS[side]]] as const) {
      const x = left + (right - left) * Math.min(1, c.z / FINISH)
      g.fillStyle = colour
      g.fillRect(x - 8, y - 8, 16, 16)
      g.lineWidth = 3
      g.strokeStyle = INK
      g.strokeRect(x - 8, y - 8, 16, 16)
    }
  }
  if (s.phase === Phase.Race && s.clock > 90) {
    const gap = Math.round(Math.abs(me.z - them.z) / METRE)
    text(g, gap < 2 ? 'Side by side' : them.z > me.z ? `${gap} m to catch` : `${gap} m ahead`, W / 2, y + 34, 20, 'center')
  }
  if (me.noteT) text(g, me.note === Note.Crash ? 'Crash' : 'Close one', W / 2, 172 - (me.noteT / NOTE_STEPS) * 14, 38, 'center')

  text(g, String(Math.round((me.v * 215) / TOP)), W - 62, 300, 58, 'right')
  text(g, 'km/h', W - 14, 300, 17, 'right')
  g.fillStyle = INK
  g.fillRect(W - 190, 312, 176, 20)
  g.fillStyle = PAPER
  g.fillRect(W - 187, 315, 170, 14)
  g.fillStyle = me.nitro ? YELLOW : '#2f8fd8'
  g.fillRect(W - 187, 315, 170 * me.tank, 14)
}

/** Over each driver. Someone behind us talks from the bottom of the picture. */
export function heads(s: State, _turn: Turn, side: Side): [Point, Point] {
  const me = s.cars[side], them = s.cars[side === 0 ? 1 : 0]
  const k = LENS / START_Z
  const mine: Point = { x: W / 2 + (me.x * HALF_ROAD - cameraX(me)) * k, y: HORIZON + EYE * k - CAR_W * HALF_ROAD * k }
  let theirs: Point = { x: W / 2 + (them.x / EDGE) * W * 0.3, y: H * 0.7 }
  const away = them.z - me.z + START_Z
  if (away > START_Z * 0.8 && away < SEE * SLICE) {
    // The same bends as in the picture, added up.
    let bend = 0, dx = 0
    for (let z = me.z - START_Z; z < them.z; z += SLICE) { bend += dx; dx += curveAt(z) }
    const q = LENS / away
    theirs = { x: W / 2 + (them.x * HALF_ROAD + bend - cameraX(me)) * q, y: HORIZON + (heightAt(me.z) + EYE - heightAt(them.z)) * q - CAR_W * HALF_ROAD * q }
  }
  return side === 0 ? [mine, theirs] : [theirs, mine]
}
