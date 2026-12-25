import { expect, it } from 'vitest'
import { Pace } from './pace.ts'

/** Plays `seconds` where a picture takes `cost(sharpness)` ms. */
function run(pace: Pace, cost: (sharpness: number) => number, seconds = 20) {
  let now = 0
  while (now < seconds * 1000) pace.frame((now += cost(pace.sharpness)))
  return pace.sharpness
}

it('leaves a fast phone alone', () => expect(run(new Pace(), () => 16.7)).toBe(2))
it('lowers the sharpness until it runs smoothly', () => expect(run(new Pace(), (s) => (s > 1.5 ? 33 : 16.7))).toBe(1.5))
it('keeps the full sharpness on a phone that saves power', () => expect(run(new Pace(), () => 33.3)).toBe(2))
it('is not fooled by the page having been away', () => {
  const pace = new Pace()
  let now = 0
  for (let i = 0; i < 400; i++) pace.frame((now += i % 4 ? 16.7 : 3000))
  expect(pace.sharpness).toBe(2)
})
