import type { Stage } from './stage.ts'
import { Button, packDrag, type GameModule, type Input, type Point, type Side } from './types.ts'

/** The piece goes a little further than the thumb, so one short stroke covers the player's half. */
const REACH_FURTHER = 1.35
/** Logical units per step while an arrow key is held. */
const KEY_STEP = 13
const NOT_THE_PITCH = 'a, button, input, textarea, select, label, dialog'

/**
 * Where the player wants their piece. A finger can rest anywhere on `surface` and moves the piece by as
 * much as it moves itself, so it never covers the play. A mouse is followed without pressing anything.
 */
export class Drag<S> {
  private target: Point | null = null
  private finger: { id: number; x: number; y: number } | null = null
  private steering = false
  private game: GameModule<S, any>
  private stage: Stage<S, any>
  private side: Side
  private held: () => Point
  private active: () => boolean
  private off = new AbortController()

  constructor(game: GameModule<S, any>, stage: Stage<S, any>, side: Side, surface: HTMLElement, held: () => Point, active: () => boolean) {
    this.game = game
    this.stage = stage
    this.side = side
    this.held = held
    this.active = active
    const { signal } = this.off
    surface.addEventListener('pointerdown', this.down, { signal })
    // Without this a phone scrolls, zooms on a double tap, or selects text.
    surface.addEventListener('touchstart', (e) => { if (e.cancelable && active() && onPitch(e)) e.preventDefault() }, { signal, passive: false })
    surface.addEventListener('contextmenu', (e) => { if (this.finger) e.preventDefault() }, { signal })
    window.addEventListener('pointermove', this.move, { signal })
    for (const end of ['pointerup', 'pointercancel'] as const) window.addEventListener(end, this.up, { signal })
    window.addEventListener('blur', () => { this.finger = null }, { signal })
  }

  destroy() { this.off.abort() }

  /** Called once a step with the keys being held. */
  read(keys: Input): Input {
    const x = (keys & Button.Right ? 1 : 0) - (keys & Button.Left ? 1 : 0)
    const y = (keys & Button.Action ? 1 : 0) - (keys & Button.Jump ? 1 : 0)
    if (x || y) {
      if (!this.steering) this.target = this.held()
      const k = KEY_STEP / Math.sqrt(x * x + y * y)
      this.shift(this.stage.unturn(x * k, y * k))
    }
    this.steering = x !== 0 || y !== 0
    if (!this.target) return 0
    const { width, height } = this.game.meta
    return packDrag(this.target.x / width, this.target.y / height)
  }

  private shift(by: Point) {
    if (this.target) this.aim({ x: this.target.x + by.x, y: this.target.y + by.y })
  }

  private aim({ x, y }: Point) {
    const { width, drag } = this.game.meta
    const { left, right, top, bottom } = drag!
    const [from, to] = this.side === 0 ? [left, right] : [width - right, width - left]
    this.target = { x: Math.min(to, Math.max(from, x)), y: Math.min(bottom, Math.max(top, y)) }
  }

  private down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || this.finger || !onPitch(e)) return
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY }
    this.target = this.held()
  }

  private move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return this.aim(this.stage.locate(e.clientX, e.clientY))
    const { finger } = this
    if (finger?.id !== e.pointerId) return
    const k = REACH_FURTHER / this.stage.cssScale
    this.shift(this.stage.unturn((e.clientX - finger.x) * k, (e.clientY - finger.y) * k))
    finger.x = e.clientX
    finger.y = e.clientY
  }

  private up = (e: PointerEvent) => { if (this.finger?.id === e.pointerId) this.finger = null }
}

const onPitch = (e: Event) => e.target instanceof Element && !e.target.closest(NOT_THE_PITCH)
