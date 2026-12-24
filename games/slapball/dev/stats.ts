// node games/slapball/dev/stats.ts [matches]
import { createBot } from '../src/bot.ts'
import { createState, result, step } from '../src/sim.ts'
import { Phase } from '../src/state.ts'

const n = Number(process.argv[2] ?? 200)
let goals = 0, left = 0, right = 0, draws = 0, overtime = 0, pops = 0, hits = 0, maxSpeed = 0, steps = 0
const winsL: number[] = []
const t0 = performance.now()
for (let m = 0; m < n; m++) {
  const s = createState(m)
  const a = createBot(m * 2 + 1), b = createBot(m * 2 + 2)
  let stuck = 0
  while (!result(s) && steps < 1e9) {
    step(s, [a(s, 0), b(s, 1)])
    steps++
    if (s.phase === Phase.Play && stuck === 149 && s.ball.stuck === 0) pops++
    stuck = s.ball.stuck
    if (s.ball.hitT === 1) hits++
    maxSpeed = Math.max(maxSpeed, Math.hypot(s.ball.vx, s.ball.vy))
  }
  goals += s.score0 + s.score1
  left += s.score0; right += s.score1
  overtime += s.overtime
  const w = result(s)!.winner
  if (w === null) draws++
  else winsL.push(w)
}
const lw = winsL.filter((w) => w === 0).length
console.log({ matches: n, goalsPerMatch: goals / n, left, right, leftWins: lw, rightWins: winsL.length - lw, draws,
  overtime, popsPerMatch: pops / n, hitsPerMatch: hits / n, maxSpeed, usPerStep: (performance.now() - t0) * 1000 / steps })
