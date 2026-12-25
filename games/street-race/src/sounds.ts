import { cheer, groan } from '../../../packages/engine/src/crowd.ts'
import type { Side, Speaker } from '../../../packages/engine/src/types.ts'
import { Note, Phase, READY, TOP } from './state.ts'
import type { Car, State } from './state.ts'

/** Top speed of each gear, as a share of the car's own. */
const GEARS = [0.2, 0.38, 0.58, 0.8, 1.6]

/** Climbs through each gear and drops back for the next, like an engine does. */
function revs(v: number): number {
  const fast = v / TOP
  const gear = GEARS.findIndex((top) => fast < top)
  const from = gear > 0 ? GEARS[gear - 1]! : 0, to = Math.min(1.4, GEARS[gear]!)
  return (gear === 0 ? 0.3 : 0.55) + (gear === 0 ? 0.7 : 0.45) * ((fast - from) / (to - from))
}

function engine(out: Speaker, key: string, c: Car, gain: number, pan: number): void {
  const r = revs(c.v)
  const pitch = 48 + r * 92 + (c.nitro ? 14 : 0)
  out.drone(`${key} low`, { wave: 'sawtooth', pitch, cut: 260 + r * 900, gain: gain * 0.2, pan })
  out.drone(`${key} high`, { wave: 'square', pitch: pitch * 1.503, cut: 180 + r * 620, gain: gain * 0.09, pan })
}

/** Hears what changed since the last picture. `seen` is what this screen shows, `sure` what the host has confirmed. */
export function listen(side: Side): (seen: State, sure: State, out: Speaker) => void {
  let phase = -1, count = 0, second = 99, tick = -1, still = 0
  let noteT = 0, bump = 0, nitro = 0

  return (seen, sure, out) => {
    const me = seen.cars[side], them = seen.cars[side === 0 ? 1 : 0]
    // Nothing moves while the match is paused, and then the engines stop too.
    still = seen.tick === tick ? still + 1 : 0
    tick = seen.tick
    if (still < 12 && seen.phase !== Phase.Over) {
      engine(out, 'mine', me, 0.8, 0)
      const apart = Math.abs(them.z - me.z) / 9000
      if (apart < 1) engine(out, 'theirs', them, 0.5 * (1 - apart) ** 2, Math.max(-0.7, Math.min(0.7, them.x - me.x)))
      out.drone('air', { wave: 'noise', pitch: 0, cut: 500 + (me.v / TOP) * 900, gain: (me.v / TOP) ** 2 * 0.07 })
      if (me.nitro) out.drone('nitro', { wave: 'noise', pitch: 0, cut: 2600, gain: 0.3 })
      if (Math.abs(me.slide) > 0.35) out.drone('tyres', { wave: 'sawtooth', pitch: 720 + Math.random() * 60, cut: 1500, gain: 0.035 * Math.abs(me.slide) })
      if (Math.abs(me.x) > 1.02 && me.v > 500) out.drone('grass', { wave: 'noise', pitch: 0, cut: 240, gain: 0.35 })
    }
    if (me.noteT && (!noteT || me.noteT < noteT)) {
      if (me.note === Note.Crash) {
        out.noise({ pitch: 900, to: 180, ms: 420, gain: 0.9, q: 0.6 })
        out.tone({ from: 150, to: 45, ms: 260, gain: 0.7, wave: 'triangle' })
        out.noise({ pitch: 4200, to: 2600, ms: 260, gain: 0.25, q: 2, at: 60 })
      } else out.noise({ pitch: 500, to: 1900, ms: 260, gain: 0.45, rise: 90 })
    }
    noteT = me.noteT
    if (me.bump && !bump) {
      out.noise({ pitch: 700, to: 250, ms: 130, gain: 0.6, q: 0.8 })
      out.tone({ from: 190, to: 80, ms: 120, gain: 0.5, wave: 'triangle' })
    }
    bump = me.bump
    if (me.nitro && !nitro) out.noise({ pitch: 700, to: 3000, ms: 300, gain: 0.5, rise: 40 })
    nitro = me.nitro

    if (sure.phase === Phase.Ready) {
      const now = Math.ceil(sure.phaseT / (READY / 3))
      if (now !== count && now > 0) out.tone({ from: 440, ms: 140, gain: 0.25, wave: 'triangle' })
      count = now
    }
    if (sure.phase !== phase) {
      if (phase === Phase.Ready && sure.phase === Phase.Race) out.tone({ from: 880, ms: 420, gain: 0.28, wave: 'triangle' })
      if (phase !== -1 && sure.phase === Phase.Over) (sure.first === side ? cheer : groan)(out)
      phase = sure.phase
    }
    const left = Math.ceil((90 * 60 - sure.clock) / 60)
    if (left !== second && left > 0 && left <= 5 && sure.phase === Phase.Race) out.tone({ from: 880, ms: 70, gain: 0.16, wave: 'square' })
    second = left
  }
}
