/** Canvas pixels per CSS pixel, at most. The first is what every phone starts with. */
const SHARPNESS = [2, 1.5, 1.2] as const
const WINDOW = 90
/** Longer than a frame at 60 a second should ever take. */
const LATE_MS = 21
/** A gap this long means the page was away, not slow. */
const AWAY_MS = 250

/**
 * Watches how smoothly pictures appear, and trades some sharpness for smoothness on slow phones.
 * If that does not help, as on a phone that saves power by showing fewer pictures, it is undone.
 */
export class Pace {
  private level = 0
  private settled = false
  private last: number | null = null
  private gaps: number[] = []
  /** The usual gap before the last change. */
  private before: number | null = null

  get sharpness(): number { return SHARPNESS[this.level]! }

  /** A new match: the first pictures of one are always slow. */
  restart() {
    this.last = null
    this.gaps = []
  }

  /** Call with the time of each picture. True when the sharpness has changed. */
  frame(now: number): boolean {
    const gap = this.last === null ? 0 : now - this.last
    this.last = now
    if (this.settled || gap <= 0 || gap > AWAY_MS || this.gaps.push(gap) < WINDOW) return false
    const late = this.gaps.filter((g) => g > LATE_MS).length / WINDOW
    const mean = this.gaps.reduce((a, b) => a + b, 0) / WINDOW
    this.gaps = []
    if (this.before !== null && mean > this.before * 0.93) {
      this.settled = true
      this.level--
      return true
    }
    this.before = null
    if (late < 0.12 || this.level === SHARPNESS.length - 1) return false
    this.before = mean
    this.level++
    return true
  }
}

/** Shared, so the next match starts with what this phone was found to manage. */
export const pace = new Pace()
