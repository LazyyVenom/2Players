import { Button } from '../../../packages/engine/src/types.ts'
import type { Input, Side } from '../../../packages/engine/src/types.ts'
import { BALL_G, FLOOR_BOUNCE } from './sim.ts'
import { BALL_R, FLOOR, HALF_W, MAX_BALL, Phase, facing } from './state.ts'
import type { State } from './state.ts'

const DELAY = 18
const THINK_EVERY = 6
const LOOKAHEAD = 50

/** Everything below works in the bot's own frame: x grows towards the goal it attacks,
 *  h is height above the floor. */
export function createBot(seed: number): (s: State, side: Side) => Input {
  let rng = (Math.imul(seed | 0, 0x85ebca6b) ^ 0x2545f491) >>> 0 || 1
  const random = () => {
    rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5
    rng >>>= 0
    return rng / 4294967296
  }

  // What the bot saw over the last DELAY steps: ball x, height, vx, vy(up).
  const seen = new Float64Array(DELAY * 4)
  let count = 0
  let think = 0
  let targetX = -200
  let aimError = 0
  let errorT = 0
  let wantJump = 0
  let holdHit = 0
  let hitWait = 0
  let hesitate = 0

  return (s, side) => {
    if (s.phase !== Phase.Play) {
      count = 0
      think = 0
      wantJump = 0
      holdHit = 0
      return 0
    }
    const f = facing(side)
    const me = s.players[side]
    const other = s.players[side === 0 ? 1 : 0]
    const x = me.x * f
    const feet = FLOOR - me.y

    const slot = (count % DELAY) * 4
    const known = count >= DELAY
    // Read the oldest sight before overwriting it.
    let bx = known ? seen[slot]! : 0
    let bh = known ? seen[slot + 1]! : 200
    let bvx = known ? seen[slot + 2]! : 0
    let bvh = known ? seen[slot + 3]! : 0
    seen[slot] = s.ball.x * f
    seen[slot + 1] = FLOOR - s.ball.y
    seen[slot + 2] = s.ball.vx * f
    seen[slot + 3] = -s.ball.vy
    count++
    if (hesitate > 0) {
      hesitate--
      return 0
    }

    if (--errorT <= 0) {
      errorT = 25 + Math.floor(random() * 40)
      aimError = (random() - 0.5) * 76
    }

    // Guess where the ball is now by rolling the old sighting forward.
    const dt = 1 / 60
    let meetX = 0
    let meetK = -1
    let nowX = bx, nowH = bh, nowVx = bvx, nowVh = bvh
    const deciding = --think <= 0
    const steps = deciding ? DELAY + LOOKAHEAD : DELAY + 4
    for (let k = 1; k <= steps; k++) {
      bvh -= BALL_G * dt
      bx += bvx * dt
      bh += bvh * dt
      if (bh < BALL_R) {
        bh = BALL_R
        bvh = bvh > -45 ? 0 : -bvh * FLOOR_BOUNCE
      }
      if (Math.abs(bx) > HALF_W - BALL_R) {
        bx = bx < 0 ? BALL_R - HALF_W : HALF_W - BALL_R
        bvx *= -0.8
      }
      bvx = Math.max(-MAX_BALL, Math.min(MAX_BALL, bvx))
      if (k === DELAY + 4) { nowX = bx; nowH = bh; nowVx = bvx; nowVh = bvh }
      if (k > DELAY && meetK < 0 && bh < 175 && bvh < 80 && Math.abs(bx - 40 - x) < 30 + (k - DELAY) * 4.4) {
        meetX = bx
        meetK = k - DELAY
      }
    }

    if (deciding) {
      think = THINK_EVERY
      if (random() < 0.09) hesitate = 12 + Math.floor(random() * 20)
      const lastX = meetK >= 0 ? meetX : bx
      const otherX = other.x * f
      const theirs = Math.abs(otherX - lastX) + 50 < Math.abs(x - lastX) && lastX > 60
      if (theirs) targetX = Math.min(-90, lastX - 260) + aimError
      else targetX = lastX - 40 + aimError * 0.7
      // Goal side first when the ball is behind or flying at our goal.
      if (nowX < x + 4 || (nowVx < -250 && lastX < -120)) targetX = Math.min(nowX, lastX) - 58
      targetX = Math.max(-380, Math.min(370, targetX))

      const near = nowX - x
      if (feet < 1) {
        const high = nowH > 165 && nowH < 265 && near > -15 && near < 85 && nowVh < 120
        const hopOver = near < 0 && near > -70 && nowH < 80 && nowVx > -300
        const shotAtGoal = nowVx < -350 && x < -240 && near < 190 && near > 0 && nowH > 120
        if ((high && random() < 0.5) || (hopOver && random() < 0.6) || (shotAtGoal && random() < 0.55)) {
          wantJump = 10 + Math.floor(random() * 14)
        }
      }
    }

    let input = 0
    if (x < targetX - 9) input |= f === 1 ? Button.Right : Button.Left
    else if (x > targetX + 9) input |= f === 1 ? Button.Left : Button.Right
    if (wantJump > 0) {
      wantJump--
      input |= Button.Jump
    }

    if (hitWait > 0) hitWait--
    if (holdHit > 0) {
      holdHit--
      input |= Button.Action
    } else if (hitWait === 0) {
      const dx = nowX + aimError * 0.5 - x
      const dh = nowH + aimError * 0.5 - feet
      if (dx > -8 && dx < 88 && dh > 8 && dh < 172) {
        if (random() < 0.11) {
          holdHit = 3
          hitWait = 30 + Math.floor(random() * 30)
        } else hitWait = 1
      }
    }
    return input
  }
}
