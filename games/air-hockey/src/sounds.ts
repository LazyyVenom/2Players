import { cheer, groan, whistle } from '../../../packages/engine/src/crowd.ts'
import type { Side, Speaker } from '../../../packages/engine/src/types.ts'
import { FIRST_READY, MATCH_STEPS, Phase } from './state.ts'
import type { State } from './state.ts'
import { W } from './table.ts'

/** Calls closer together than this are one knock, seen twice when a guess about the puck is corrected. */
const APART = 4

/** Hears what changed since the last picture. `seen` is what this screen shows, `sure` what the host has confirmed. */
export function listen(side: Side): (seen: State, sure: State, out: Speaker) => void {
  let frame = 0
  let hitT = 0, knockAt = -99, phase = -1, count = 0, second = 99

  return (seen, sure, out) => {
    frame++
    const p = seen.puck
    if (p.hitT > 0 && (hitT === 0 || p.hitT < hitT) && frame - knockAt > APART) {
      knockAt = frame
      const pan = (p.hitX / W - 0.5) * 1.2
      if (p.rail) out.tone({ from: 520, to: 330, ms: 60, gain: 0.08 + p.hard * 0.16, wave: 'triangle', pan })
      else {
        // Hard plastic on hard plastic, a little higher with each hit of a rally.
        const up = 1 + p.heat * 0.06
        out.noise({ pitch: 3100 * up, to: 1500, ms: 45, gain: 0.25 + p.hard * 0.5, q: 1.4, pan })
        out.tone({ from: 980 * up, to: 520, ms: 70, gain: 0.14 + p.hard * 0.26, wave: 'triangle', pan })
        if (p.hard > 0.6) out.tone({ from: 190, to: 70, ms: 150, gain: 0.45, wave: 'triangle', pan })
      }
    }
    hitT = p.hitT

    if (sure.phase === Phase.Ready && sure.clock === MATCH_STEPS && !sure.late) {
      const now = Math.ceil(sure.phaseT / (FIRST_READY / 3))
      if (now !== count && now > 0) out.tone({ from: 520, ms: 110, gain: 0.2, wave: 'triangle' })
      count = now
    }
    if (sure.phase !== phase) {
      const scored = sure.phase === Phase.Goal || (sure.phase === Phase.Over && (sure.puck.x <= 0 || sure.puck.x >= W))
      if (phase === Phase.Ready && sure.phase === Phase.Play) whistle(out, 0, 130)
      else if (phase !== -1 && scored) {
        // The puck drops into the box behind the goal.
        const pan = sure.scorer === 0 ? 0.6 : -0.6
        out.tone({ from: 240, to: 90, ms: 200, gain: 0.5, wave: 'triangle', pan })
        out.noise({ pitch: 1600, to: 500, ms: 220, gain: 0.35, pan, at: 60 })
        whistle(out, 60, 380)
        if (sure.scorer === side) cheer(out)
        else groan(out)
      }
      if (phase !== -1 && sure.phase === Phase.Over) {
        whistle(out, 500, 200)
        whistle(out, 780, 600)
        const mine = side === 0 ? sure.score0 - sure.score1 : sure.score1 - sure.score0
        if (mine > 0) cheer(out, 700)
      }
      if (phase === Phase.Play && sure.phase === Phase.Ready) whistle(out, 0, 260)
      phase = sure.phase
    }
    const left = Math.ceil(sure.clock / 60)
    if (left !== second && left > 0 && left <= 5 && sure.phase === Phase.Play) {
      out.tone({ from: 880, ms: 70, gain: 0.16, wave: 'square' })
    }
    second = left
  }
}
