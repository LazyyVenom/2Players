// node games/street-race/dev/stats.ts [matches]
import type { Input } from '../../../packages/engine/src/types.ts'
import { createBot } from '../src/bot.ts'
import { NITRO } from '../src/meta.ts'
import { createState, hud, result, step } from '../src/sim.ts'
import { Note, decode, encode } from '../src/state.ts'
import type { State } from '../src/state.ts'

const n = Number(process.argv[2] ?? 100)
const people: Record<string, (seed: number) => (s: State) => Input> = {
  bot: (seed) => { const b = createBot(seed); return (s) => b(s, 0) },
  /** Drives like the bot but reacts a third of a second late and uses nitro whenever there is any. */
  late: (seed) => { const b = createBot(seed); const past: Input[] = []; return (s) => { past.push(b(s, 0) & 7); return (past.length > 20 ? past.shift()! : 0) | (s.cars[0].tank > 0.3 ? NITRO : 0) } },
  asleep: () => () => 0,
}
for (const [name, make] of Object.entries(people)) {
  let left = 0, draws = 0, time = 0, longest = 0, gap = 0, crashes = 0, close = 0, bumps = 0, top = 0, steps = 0, broken = 0, swaps = 0
  const t0 = performance.now()
  for (let i = 0; i < n; i++) {
    let s = createState(i * 7919 + 1)
    const a = make(i + 1), b = createBot(i + 5000)
    while (!result(s)) {
      const { first } = s
      step(s, [a(s), b(s, 1)])
      steps++
      if (s.first !== first) swaps++
      if (s.cars[0].bump === 1) bumps++
      if (s.cars[0].noteT === 1) s.cars[0].note === Note.Crash ? crashes++ : close++
      top = Math.max(top, s.cars[0].v)
      if (steps % 97 === 0) {
        const copy = decode(encode(s))
        if (JSON.stringify(copy) !== JSON.stringify(s)) broken++
        s = copy
      }
    }
    hud(s)
    const { winner } = result(s)!
    if (winner === 0) left++
    else if (winner === null) draws++
    time += s.clock / 60; longest = Math.max(longest, s.clock / 60); gap += Math.abs(s.cars[0].z - s.cars[1].z) / 210
  }
  const r = (v: number) => +(v / n).toFixed(1)
  console.log(name.padEnd(7), JSON.stringify({ leftWins: left, of: n, draws, seconds: r(time), longest: +longest.toFixed(1), gapMetres: r(gap), leadChanges: r(swaps), crashes: r(crashes), closePasses: r(close), bumps: r(bumps), kmh: Math.round(top * 215 / 12500), broken, usPerStep: +((performance.now() - t0) * 1000 / steps).toFixed(1) }))
}
