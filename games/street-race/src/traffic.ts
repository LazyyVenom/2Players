import { FINISH } from './road.ts'
import { TOP } from './state.ts'

export interface Other { from: number; x: number; v: number; colour: string; van: boolean }

const COUNT = 52
const LANES = [-0.66, 0, 0.66] as const
/** Everyone in a lane goes equally fast, so they never drive into each other. */
const SPEEDS = [0.4, 0.35, 0.3] as const
const COLOURS = ['#8ea3b5', '#e9e4d4', '#3f7a74', '#7b5a86', '#c98a4b']

let made: { seed: number; list: Other[] } | null = null

/** The same for the same seed, on every computer. */
export function trafficFor(seed: number): Other[] {
  if (made?.seed === seed) return made.list
  let rng = seed >>> 0
  const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32
  random()
  // They drive on during the race, so they start spread over the first part of the road only.
  const room = (FINISH * 0.64 - 24000) / COUNT
  const list: Other[] = []
  const last = [0, 0, 0]
  for (let i = 0; i < COUNT; i++) {
    const from = 24000 + (i + random() * 0.6) * room
    let lane = Math.floor(random() * 3)
    if (from - last[lane]! < 3000) lane = (lane + 1) % 3
    last[lane] = from
    list.push({ from, x: LANES[lane]!, v: TOP * SPEEDS[lane]!, colour: COLOURS[i % 5]!, van: i % 4 === 0 })
  }
  made = { seed, list }
  return list
}

/** `clock` in steps. */
export const whereIs = (t: Other, clock: number) => t.from + (t.v * clock) / 60
