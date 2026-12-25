/** The road: a list of short slices, each with a bend, a height and what stands beside it. Units are the road's own. */
export const SLICE = 200
/** Half the width of the road. A car's x is a share of this, 0 in the middle. */
export const HALF_ROAD = 2000

export interface Thing { kind: 'block' | 'lamp' | 'palm' | 'sign'; side: 1 | -1; off: number; w: number; h: number; colour: string }
export interface Slice { curve: number; y: number; things: Thing[] }

/** Slices, bend, climb. */
const STRETCHES = [
  [180, 0, 0], [170, 3.2, 900], [120, 0, -900], [190, -4.2, 0], [150, 0, 2100], [130, 3, -1500], [170, 5, 0],
  [110, -5, 700], [200, 0, -1300], [160, -3.4, 1500], [120, 0, -1500], [210, 4.6, 0], [150, -4.6, 1100],
  [220, 0, -1100], [160, 3.6, 0], [140, -5.2, 0], [200, 0, 1600], [150, 2.6, -1600], [270, 0, 0],
  // After the finish, only to look at.
  [420, 0, 0],
] as const

export const road: Slice[] = []
for (const [n, curve, climb] of STRETCHES) {
  const from = road.at(-1)?.y ?? 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    // Only the bend matters to the rules, so only the height may use Math.cos.
    road.push({ curve: curve * Math.min(1, Math.min(t, 1 - t) * 4), y: from + climb * (1 - Math.cos(Math.PI * t)) / 2, things: [] })
  }
}
export const FINISH = (road.length - 400) * SLICE
/** Nobody gets further than this. */
export const END = FINISH + 100 * SLICE

const WALLS = ['#a94f43', '#c98a4b', '#4d6a8f', '#7b5a86', '#3f7a74', '#b9a27c']
let rng = 7
const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32
const either = () => (random() < 0.5 ? 1 : -1)
for (let i = 14; i < road.length; i++) {
  const { things } = road[i]!
  if (i % 9 === 0) for (const side of [-1, 1] as const) {
    if (random() < 0.8) things.push({ kind: 'block', side, off: 1.75 + random() * 0.9, w: 2600 + random() * 2200, h: 2600 + random() * 7000, colour: WALLS[Math.floor(random() * 6)]! })
  }
  if (i % 14 === 4) things.push({ kind: 'lamp', side: i % 28 < 14 ? 1 : -1, off: 1.12, w: 700, h: 2500, colour: '#1d2230' })
  if (i % 11 === 6 && random() < 0.6) things.push({ kind: 'palm', side: either(), off: 1.35, w: 1300, h: 2100, colour: '#2c7a5a' })
  if (i % 95 === 60) things.push({ kind: 'sign', side: either(), off: 1.25, w: 1900, h: 1700, colour: '#f4c20d' })
}

const slice = (z: number) => Math.max(0, Math.min(road.length - 2, Math.floor(z / SLICE)))
export const curveAt = (z: number) => road[slice(z)]!.curve
export function heightAt(z: number): number {
  const i = slice(z), t = z / SLICE - i
  return road[i]!.y * (1 - t) + road[i + 1]!.y * t
}
