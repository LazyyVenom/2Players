import type { Sprite } from '../../../packages/engine/src/raster.ts'

type Ctx = CanvasRenderingContext2D
export const INK = '#1d2230', PAPER = '#fbf5e4', RED = '#d8392b', YELLOW = '#f4c20d', GLASS = '#2d3b52', FLAME = '#4db4f5'
const LINE = 0.022

function shape(g: Ctx, points: readonly number[], fill: string, line = 0): void {
  g.beginPath()
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!)
  g.closePath()
  g.fillStyle = fill
  g.fill()
  if (!line) return
  g.lineWidth = line
  g.strokeStyle = INK
  g.stroke()
}

export interface Pose { lean: number; turn: number; nitro: boolean; brake: boolean; rider: Sprite }

/** Everything below is drawn one unit wide, standing on y = 0, seen from behind. */
function stand(g: Ctx, x: number, y: number, w: number, lean: number): void {
  g.save()
  g.translate(x, y)
  g.scale(w, w)
  g.rotate(lean)
  g.lineJoin = 'round'
  g.fillStyle = 'rgb(29 34 48 / 0.35)'
  g.fillRect(-0.54, -0.03, 1.08, 0.06)
  g.fillStyle = INK
  g.fillRect(-0.47, -0.16, 0.18, 0.17)
  g.fillRect(0.29, -0.16, 0.18, 0.17)
}

function tail(g: Ctx, colour: string, t: number, brake: boolean): void {
  shape(g, [-0.5, -0.13, -0.5, -0.36, -0.42 + t, -0.46, 0.42 + t, -0.46, 0.5, -0.36, 0.5, -0.13], colour, LINE)
  shape(g, [-0.46, -0.13, -0.46, -0.2, 0.46, -0.2, 0.46, -0.13], INK)
  for (const s of [-1, 1]) shape(g, [s * 0.46, -0.34, s * 0.25, -0.33, s * 0.25, -0.255, s * 0.46, -0.25], brake ? '#ff6a58' : '#b3261c', LINE * 0.7)
  shape(g, [-0.12, -0.31, 0.12, -0.31, 0.12, -0.235, -0.12, -0.235], PAPER, LINE * 0.6)
}

export function otherCar(g: Ctx, x: number, y: number, w: number, colour: string, van: boolean): void {
  stand(g, x, y, w, 0)
  const tall = van ? 0.2 : 0
  shape(g, [-0.36, -0.44, -0.29, -0.68 - tall, 0.29, -0.68 - tall, 0.36, -0.44], colour, LINE)
  shape(g, [-0.29, -0.47, -0.24, -0.635 - tall, 0.24, -0.635 - tall, 0.29, -0.47], GLASS, LINE * 0.7)
  tail(g, colour, 0, false)
  g.restore()
}

/** Open at the top, with the driver's hands in the air. */
export function raceCar(g: Ctx, x: number, y: number, w: number, colour: string, p: Pose): void {
  stand(g, x, y, w, p.lean)
  const t = p.turn * 0.07
  if (p.nitro) for (const s of [-0.24, 0.24]) {
    const l = 0.14 + Math.random() * 0.12
    shape(g, [s - 0.055, -0.12, s + 0.055, -0.12, s + 0.02, -0.12 + l, s - 0.02, -0.12 + l], FLAME)
    shape(g, [s - 0.028, -0.12, s + 0.028, -0.12, s, -0.12 + l * 0.6], '#fff')
  }
  // The windscreen is on the far side of the driver.
  shape(g, [-0.35 + t, -0.44, -0.28 + t * 2, -0.64, 0.28 + t * 2, -0.64, 0.35 + t, -0.44], '#9cc4dd', LINE)
  const { image } = p.rider
  g.drawImage(image, -0.34 + t * 1.5, -1.0, 0.68, 0.68)
  tail(g, colour, t, p.brake)
  g.fillStyle = PAPER
  g.fillRect(-0.1 + t, -0.455, 0.07, 0.12)
  g.fillRect(0.03 + t, -0.455, 0.07, 0.12)
  for (const s of [-0.38, 0.38]) shape(g, [s - 0.02 + t, -0.53, s + 0.02 + t, -0.53, s + 0.02 + t, -0.44, s - 0.02 + t, -0.44], INK)
  shape(g, [-0.48 + t, -0.57, 0.48 + t, -0.57, 0.48 + t, -0.515, -0.48 + t, -0.515], colour, LINE)
  g.restore()
}
