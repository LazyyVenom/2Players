/** Phones only. Tablets and laptops with touch screens have room for the browser's own bars. */
const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 500

let ours = false

/**
 * Fills the screen and turns it sideways. Must be called from a tap. Browsers that cannot do it
 * (Safari on iPhone) refuse quietly and the match works in whichever way the phone is held.
 */
export async function fillScreen() {
  if (!isPhone() || document.fullscreenElement) return
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    ours = true
    await (screen.orientation as ScreenOrientation & { lock(to: string): Promise<void> }).lock('landscape')
  } catch {}
}

/** Undoes fillScreen, but leaves full screen alone when the player turned it on themselves. */
export function restoreScreen() {
  if (ours && document.fullscreenElement) document.exitFullscreen().catch(() => {})
  ours = false
}

/** A short buzz, on phones that have one. */
export const buzz = (ms: number) => void navigator.vibrate?.(ms)
