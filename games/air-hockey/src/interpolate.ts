import { cloneState } from './state.ts'
import type { State } from './state.ts'

/** Blends positions only; everything else comes from the later state. */
export function interpolate(a: State, b: State, t: number): State {
  const s = cloneState(b)
  const mix = (x: number, y: number) => x + (y - x) * t
  for (const i of [0, 1] as const) {
    s.mallets[i].x = mix(a.mallets[i].x, b.mallets[i].x)
    s.mallets[i].y = mix(a.mallets[i].y, b.mallets[i].y)
  }
  // A new serve, or a second of play that never arrived, should cut and not slide across the table.
  if (Math.abs(a.puck.x - b.puck.x) + Math.abs(a.puck.y - b.puck.y) < 260 && !(a.phase === 2 && b.phase === 0)) {
    s.puck.x = mix(a.puck.x, b.puck.x)
    s.puck.y = mix(a.puck.y, b.puck.y)
  }
  return s
}
