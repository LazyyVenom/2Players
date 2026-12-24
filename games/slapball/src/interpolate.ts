import { cloneState } from './state.ts'
import type { State } from './state.ts'

const TURN = Math.PI * 2

/** Blends positions only; everything else comes from the later state. */
export function interpolate(a: State, b: State, t: number): State {
  const s = cloneState(b)
  // A kickoff reset or a dropped second of play should cut, not slide across the hall.
  const jump = Math.abs(a.ball.x - b.ball.x) + Math.abs(a.ball.y - b.ball.y) > 260
  const reset = a.phase !== b.phase && b.phase === 0
  if (jump || reset) return s
  const mix = (x: number, y: number) => x + (y - x) * t
  s.ball.x = mix(a.ball.x, b.ball.x)
  s.ball.y = mix(a.ball.y, b.ball.y)
  s.ball.sq = mix(a.ball.sq, b.ball.sq)
  let turn = b.ball.rot - a.ball.rot
  if (turn > Math.PI) turn -= TURN
  else if (turn < -Math.PI) turn += TURN
  s.ball.rot = a.ball.rot + turn * t
  for (let i = 0; i < 2; i++) {
    const p = a.players[i]!
    const q = b.players[i]!
    const o = s.players[i]!
    o.x = mix(p.x, q.x); o.y = mix(p.y, q.y)
    o.fx = mix(p.fx, q.fx); o.fy = mix(p.fy, q.fy)
    o.bx = mix(p.bx, q.bx); o.by = mix(p.by, q.by)
  }
  return s
}
