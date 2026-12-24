import type { GameMeta, Input } from './types.ts'

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || t.matches('input, textarea, select'))

export const buttonMask = (controls: GameMeta['controls']) => controls.reduce((mask, c) => mask | c.button, 0)

/** Held buttons. Presses shorter than one step are remembered until the next read. */
export class ButtonState {
  private keys = new Map<string, number>()
  private touch = 0
  private tapped = 0

  press(key: string, button: number) {
    this.keys.set(key, button)
    this.tapped |= button
  }
  release(key: string) { this.keys.delete(key) }
  setTouch(input: Input) {
    this.tapped |= input & ~this.touch
    this.touch = input
  }
  clearKeys() {
    this.keys.clear()
    this.tapped = 0
  }
  clear() {
    this.clearKeys()
    this.touch = 0
  }
  read(): Input {
    let input = this.touch | this.tapped
    for (const button of this.keys.values()) input |= button
    this.tapped = 0
    return input
  }
}

/** Keys in meta.controls may be KeyboardEvent.code ("KeyA") or .key ("a") values. */
export function listenToKeyboard(controls: GameMeta['controls'], state: ButtonState, active: () => boolean): () => void {
  const map = new Map<string, number>()
  for (const c of controls) for (const k of c.keys) map.set(k.toLowerCase(), (map.get(k.toLowerCase()) ?? 0) | c.button)

  const down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return state.clearKeys() // macOS drops keyup while Cmd is held
    if (!active() || isEditable(e.target)) return
    const button = map.get(e.code.toLowerCase()) ?? map.get(e.key.toLowerCase())
    if (button === undefined) return
    e.preventDefault() // no page scrolling, no re-clicking a focused button with Space
    if (!e.repeat) state.press(e.code, button)
  }
  const up = (e: KeyboardEvent) => state.release(e.code)
  const blur = () => state.clear()
  const focus = (e: FocusEvent) => { if (isEditable(e.target)) state.clearKeys() }

  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  document.addEventListener('focusin', focus)
  return () => {
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', blur)
    document.removeEventListener('focusin', focus)
  }
}
