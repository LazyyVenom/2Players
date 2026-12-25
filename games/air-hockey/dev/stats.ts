// node games/air-hockey/dev/stats.ts [matches]
import { packDrag } from '../../../packages/engine/src/types.ts'
import type { Input } from '../../../packages/engine/src/types.ts'
import { createBot } from '../src/bot.ts'
import { createState, result, step } from '../src/sim.ts'
import { Phase, decode, encode } from '../src/state.ts'
import type { State } from '../src/state.ts'
import { H, W } from '../src/table.ts'

const n = Number(process.argv[2] ?? 200)

/** Eyes and a thumb: sees the table 13 steps late, is off by a little, and rests between pushes. */
const person = (sharp: number) => (seed: number) => {
  let rng = seed
  const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const past: { x: number; y: number; vx: number; vy: number }[] = []
  let ex = 0, ey = 0, away = 0
  return (s: State): Input => {
    past.push({ ...s.puck })
    const p = past.length > 13 ? past.shift()! : past[0]!
    const m = s.mallets[0]
    if (s.tick % 25 === 0) { ex = (random() - 0.5) * 60 / sharp; ey = (random() - 0.5) * 60 / sharp }
    const y = p.y + p.vy * 0.2 * sharp, x = p.x + p.vx * 0.2 * sharp
    if (away > 0) away--
    else if (Math.abs(m.x - x) < 70 && Math.abs(m.y - y) < 50) away = 22
    const hit = p.x < 440 && away === 0 && p.x > m.x - 10
    const tx = hit ? x + 40 + ex : 130, ty = p.x < 480 || p.vx < 0 ? y + ey : 240
    return packDrag(Math.max(0, Math.min(0.44, tx / W)), Math.max(0, Math.min(1, ty / H)))
  }
}

/** Stand-ins for people on the left. */
const people: Record<string, (seed: number) => (s: State) => Input> = {
  bot: (seed) => { const b = createBot(seed); return (s) => b(s, 0) },
  slow: person(0.6),
  person: person(1),
  still: () => () => 0,
  /** Runs straight at the puck with a fast thumb and no plan. */
  chaser: () => (s) => packDrag(Math.max(0, Math.min(0.44, (s.puck.x - (s.puck.x < 400 ? 0 : 280)) / W)), Math.max(0, Math.min(1, s.puck.y / H))),
  /** Stays home, blocks, and pushes back what comes near. */
  keeper: () => (s) => packDrag((s.puck.x < 330 && s.puck.x > s.mallets[0].x ? s.puck.x : 90) / W, Math.max(0, Math.min(1, (s.puck.x < 480 ? s.puck.y : 240 + (s.puck.y - 240) * 0.4) / H))),
}
for (const [name, make] of Object.entries(people)) {
  let left = 0, right = 0, wins = 0, losses = 0, overtime = 0, late = 0, hits = 0, top = 0, steps = 0, broken = 0
  const t0 = performance.now()
  for (let i = 0; i < n; i++) {
    let s = createState(i * 7919 + 1)
    const a = make(i + 1), b = createBot(i + 5000)
    while (!result(s) && steps < 1e8) {
      const was = s.phase
      step(s, [a(s), b(s, 1)])
      steps++
      if (was === Phase.Play && s.phase === Phase.Ready) late++
      if (s.puck.hitT === 1 && !s.puck.rail) hits++
      top = Math.max(top, Math.hypot(s.puck.vx, s.puck.vy))
      if (steps % 97 === 0) {
        try {
          const copy = decode(encode(s))
          if (JSON.stringify(copy) !== JSON.stringify(s)) broken++
          s = copy
        } catch { broken++ }
      }
    }
    left += s.score0; right += s.score1; overtime += s.overtime
    const w = result(s)?.winner
    if (w === 0) wins++
    else if (w === 1) losses++
  }
  console.log(name.padEnd(7), { left: left / n, right: right / n, wins, losses, draws: n - wins - losses, overtime,
    late: late / n, hits: hits / n, top: Math.round(top), broken, usPerStep: +((performance.now() - t0) * 1000 / steps).toFixed(2) })
}
