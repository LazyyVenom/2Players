import type { Thing } from './road.ts'
import { INK } from './cars.ts'
import { signText } from './text.ts'

type Ctx = CanvasRenderingContext2D
/** What far things fade towards: the lowest band of the sunset. */
const HAZE = [240, 166, 110] as const
const faded = new Map<string, string>()

/** A colour at a distance of 0 to 1, in flat steps. */
export function fade(colour: string, far: number): string {
  const step = Math.round(Math.max(0, Math.min(1, far)) * 12)
  const key = colour + step
  let out = faded.get(key)
  if (!out) {
    const t = (step / 12) ** 1.6 * 0.92
    out = `rgb(${HAZE.map((haze, i) => { const c = parseInt(colour.slice(1 + i * 2, 3 + i * 2), 16); return Math.round(c + (haze - c) * t) }).join()})`
    faded.set(key, out)
  }
  return out
}

const BANDS = ['#3d4a78', '#7a5a86', '#c56c6c', '#eb9560', '#f0a66e']

/** `turned` is how far the bends have turned us, so the city slides past behind them. */
export function sky(g: Ctx, w: number, h: number, horizon: number, turned: number): void {
  BANDS.forEach((colour, i) => {
    g.fillStyle = colour
    g.fillRect(-20, Math.round((i * horizon) / 4.4) - (i ? 0 : 20), w + 40, i < 4 ? horizon / 4.4 + 21 : h * 0.3)
  })
  g.fillStyle = '#f9d77e'
  g.beginPath()
  g.arc(w / 2 - ((turned * w) % (w * 2)), horizon * 0.8, h * 0.12, 0, 7)
  g.fill()
  const wide = w / 26
  for (const [pace, colour, tall] of [[0.5, '#8a5f7e', 0.2], [1, '#5a4a70', 0.13]] as const) {
    const at = turned * pace * 26, whole = Math.floor(at)
    g.fillStyle = colour
    for (let i = -1; i < 28; i++) {
      const up = h * tall * (0.35 + 0.65 * Math.abs(Math.sin((i + whole) * 12.9898 + pace)))
      g.fillRect((i - (at - whole)) * wide, horizon - up, wide + 1, up + 60)
    }
  }
}

const LIT = '#f6d98a', UNLIT = '#37465e'
const isLit = (row: number, column: number, skew: number) => (row * 7 + column * 5 + skew) % 3 !== 0
const walls = new Map<string, HTMLCanvasElement>()

/** All the windows of a house, seen from some way off. */
function windows(rows: number, skew: number, far: number): HTMLCanvasElement {
  const lit = fade(LIT, far), key = `${rows} ${skew} ${lit}`
  let wall = walls.get(key)
  if (wall) return wall
  wall = document.createElement('canvas')
  wall.width = 96
  wall.height = rows * 24
  const g = wall.getContext('2d')!, tall = wall.height / (rows + 0.6)
  for (let r = 0; r < rows; r++) for (let q = 0; q < 4; q++) {
    g.fillStyle = isLit(r, q, skew) ? lit : fade(UNLIT, far)
    g.fillRect(24 * (q + 0.25), tall * (r + 0.35), 12, 12)
  }
  walls.set(key, wall)
  return wall
}

/** `k` is screen units per road unit at that distance. */
export function thing(g: Ctx, t: Thing, x: number, y: number, k: number, far: number): void {
  const w = t.w * k, h = t.h * k, out = t.side
  const left = out > 0 ? x : x - w
  const { a, e } = g.getTransform()
  // Leaves and lamps reach further than their own width.
  if (left - w > (g.canvas.width - e) / a || left + w * 2 < -e / a) return
  if (t.kind === 'block') {
    const dark = w * 0.22, front = out > 0 ? left + dark : left
    g.fillStyle = fade(t.colour, far)
    g.fillRect(left, y - h, w, h)
    g.fillStyle = fade('#2d3b52', far)
    g.fillRect(out > 0 ? left : left + w - dark, y - h, dark, h)
    if (w < 8) return
    const rows = Math.min(12, Math.round(t.h / 620)), wide = (w - dark) / 4, skew = Math.round(t.w) % 3
    // Close up every window is painted. Further off the whole wall is one ready-made picture.
    if (w * a < 200) return g.drawImage(windows(rows, skew, far), front, y - h, w - dark, h)
    const tall = h / (rows + 0.6), high = (h / rows) * 0.5
    for (const lit of [true, false]) {
      g.fillStyle = fade(lit ? LIT : UNLIT, far)
      for (let r = 0; r < rows; r++) for (let q = 0; q < 4; q++) {
        if (isLit(r, q, skew) === lit) g.fillRect(front + wide * (q + 0.25), y - h + tall * (r + 0.35), wide * 0.5, high)
      }
    }
  } else if (t.kind === 'lamp') {
    g.strokeStyle = fade(INK, far)
    g.lineWidth = Math.max(0.6, 70 * k)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x, y - h)
    g.lineTo(x - out * w, y - h - 150 * k)
    g.stroke()
    g.fillStyle = fade('#fff2b8', far)
    g.fillRect(x - out * w - 130 * k, y - h - 150 * k, 260 * k, 90 * k)
  } else if (t.kind === 'palm') {
    g.strokeStyle = fade('#7a5236', far)
    g.lineWidth = Math.max(0.6, 120 * k)
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + 160 * k, y - h / 2, x, y - h)
    g.stroke()
    g.strokeStyle = fade(t.colour, far)
    g.lineWidth = Math.max(0.6, 150 * k)
    g.beginPath()
    for (const [a, b] of [[-1, 0.35], [-0.8, -0.3], [0, -0.55], [0.8, -0.3], [1, 0.35]] as const) {
      g.moveTo(x, y - h)
      g.quadraticCurveTo(x + a * w * 0.35, y - h - w * 0.4, x + a * w * 0.62, y - h + b * w * 0.55)
    }
    g.stroke()
  } else {
    g.fillStyle = fade(INK, far)
    for (const leg of [0.2, 0.8]) g.fillRect(left + w * leg - 40 * k, y - h, 80 * k, h)
    g.fillRect(left, y - h - 900 * k, w, 1000 * k)
    g.fillStyle = fade(t.colour, far)
    g.fillRect(left + 50 * k, y - h - 850 * k, w - 100 * k, 900 * k)
    if (w < 14) return
    g.drawImage(signText(), left + w * 0.07, y - h - 680 * k, w * 0.86, w * 0.215)
  }
}
