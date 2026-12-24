import { STEP_HZ } from './types.ts'

export const STEP_MS = 1000 / STEP_HZ
/** After a stall the game slows down instead of racing to catch up. */
export const MAX_CATCH_UP = 6

/** Turns irregular frame times into fixed steps. */
export class Stepper {
  private last: number | null = null
  private owed = 0

  /** Runs the steps due at `now` and returns how far we are into the next one, 0..1. */
  advance(now: number, step: () => void): number {
    const elapsed = this.last === null ? 0 : Math.max(0, now - this.last)
    this.last = now
    this.owed = Math.min(this.owed + elapsed, MAX_CATCH_UP * STEP_MS)
    // The epsilon keeps rounding from pushing a due step into the next frame.
    while (this.owed >= STEP_MS - 1e-6) {
      this.owed = Math.max(0, this.owed - STEP_MS)
      step()
    }
    return this.owed / STEP_MS
  }
}
