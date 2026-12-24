import type { Side, Speaker } from '../../../packages/engine/src/types.ts'
import { BAR_Y, BALL_R, FLOOR, GOAL_X, HALF_W, MATCH_STEPS, MAX_HEAT, Phase } from './state.ts'
import type { State } from './state.ts'

/** Calls closer together than this are one contact, seen twice when a guess about the ball is corrected. */
const APART = 5

/**
 * Hears what changed since the last picture. It only ever reads the state, so sound can never
 * affect a match. `seen` is what this screen shows; `sure` is what the host has confirmed.
 */
export function listen(side: Side): (seen: State, sure: State, out: Speaker) => void {
  let frame = 0
  let hitT = 0, sq = 0, heat = 0, phase = -1, count = 0, second = 99
  let hitAt = -99, bounceAt = -99
  const feet = [{ ground: 1, swing: 0, landT: 0 }, { ground: 1, swing: 0, landT: 0 }]

  return (seen, sure, out) => {
    frame++
    const b = seen.ball
    const pan = (b.x / HALF_W) * 0.6

    if (b.hitT > 0 && (hitT === 0 || b.hitT < hitT) && frame - hitAt > APART) {
      hitAt = frame
      const slapped = b.heat > heat || b.heat === MAX_HEAT
      // Each hit in a rally sounds a little higher than the one before.
      const up = 1 + b.heat * 0.09
      if (b.smash) {
        out.noise({ pitch: 2400, to: 500, ms: 190, gain: 0.9, q: 0.7, pan })
        out.tone({ from: 260 * up, to: 60, ms: 240, gain: 0.7, wave: 'triangle', pan })
        out.tone({ from: 700 * up, to: 1500 * up, ms: 130, gain: 0.16, wave: 'square', pan, at: 30 })
      } else if (slapped) {
        out.noise({ pitch: 1500 * up, to: 700, ms: 80, gain: 0.6, q: 0.8, pan })
        out.tone({ from: 230 * up, to: 95, ms: 120, gain: 0.45, wave: 'triangle', pan })
      } else out.tone({ from: 150, to: 65, ms: 110, gain: 0.45, wave: 'triangle', pan })
    } else if (b.sq > sq + 0.1 && frame - hitAt > APART && frame - bounceAt > APART) {
      bounceAt = frame
      const hard = Math.min(1, b.sq)
      const onBar = Math.abs(Math.abs(b.x) - GOAL_X) < 34 && Math.abs(b.y - BAR_Y) < 34
      if (onBar) {
        out.tone({ from: 1240, to: 1180, ms: 420, gain: 0.2 + hard * 0.2, pan })
        out.tone({ from: 2090, to: 2040, ms: 260, gain: 0.1 + hard * 0.1, pan })
      } else {
        const floor = b.y > FLOOR - BALL_R - 6
        out.tone({ from: floor ? 190 : 240, to: floor ? 80 : 120, ms: 90, gain: 0.12 + hard * 0.3, pan })
      }
    }
    hitT = b.hitT; sq = b.sq; heat = b.heat

    seen.players.forEach((p, i) => {
      const was = feet[i]!
      const at = (p.x / HALF_W) * 0.6
      if (was.ground && !p.ground && p.vy < 0) out.tone({ from: 240, to: 430, ms: 90, gain: 0.09, wave: 'triangle', pan: at })
      if (p.swing > 0 && was.swing === 0) out.noise({ pitch: 700, to: 1700, ms: 110, gain: 0.12, rise: 40, pan: at })
      if (p.landT > 0 && was.landT === 0 && p.landV > 60) out.tone({ from: 110, to: 55, ms: 80, gain: 0.2, pan: at })
      was.ground = p.ground; was.swing = p.swing; was.landT = p.landT
    })

    if (sure.phase === Phase.Kickoff && sure.clock === MATCH_STEPS) {
      const now = Math.ceil(sure.phaseT / 40)
      if (now !== count && now > 0) out.tone({ from: 520, ms: 110, gain: 0.2, wave: 'triangle' })
      count = now
    }
    if (sure.phase !== phase) {
      if (phase === Phase.Kickoff && sure.phase === Phase.Play) whistle(out, 0, 170)
      else if (phase !== -1 && sure.phase === Phase.Goal) {
        whistle(out, 0, 420)
        out.noise({ pitch: 3200, to: 1200, ms: 260, gain: 0.25, pan: sure.scorer === 0 ? 0.6 : -0.6 })
        if (sure.scorer === side) cheer(out)
        else groan(out)
      } else if (phase !== -1 && sure.phase === Phase.Over) {
        whistle(out, 0, 200)
        whistle(out, 280, 200)
        whistle(out, 560, 650)
        const mine = side === 0 ? sure.score0 - sure.score1 : sure.score1 - sure.score0
        if (mine > 0) cheer(out, 500)
      }
      phase = sure.phase
    }
    const left = Math.ceil(sure.clock / 60)
    if (left !== second && left > 0 && left <= 5 && sure.phase === Phase.Play) {
      out.tone({ from: 880, ms: 70, gain: 0.16, wave: 'square' })
    }
    second = left
  }
}

/** Two close notes beating against each other, like the pea in a referee's whistle. */
function whistle(out: Speaker, at: number, ms: number) {
  out.tone({ from: 2150, to: 2080, ms, gain: 0.11, wave: 'square', at })
  out.tone({ from: 2192, to: 2125, ms, gain: 0.11, wave: 'square', at })
}

function cheer(out: Speaker, at = 60) {
  out.noise({ pitch: 700, to: 1100, q: 0.6, ms: 1500, gain: 0.55, rise: 260, at })
  out.noise({ pitch: 1900, to: 2300, q: 1.2, ms: 1200, gain: 0.22, rise: 320, at })
  ;[523, 659, 784, 1047].forEach((note, i) => out.tone({ from: note, ms: 170, gain: 0.16, wave: 'triangle', at: at + i * 85 }))
}

function groan(out: Speaker) {
  out.noise({ pitch: 520, to: 300, q: 1.4, ms: 800, gain: 0.35, rise: 160, at: 60 })
  out.tone({ from: 330, to: 208, ms: 480, gain: 0.14, wave: 'triangle', at: 120 })
}
