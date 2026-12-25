import type { Speaker } from './speaker.ts'

/** Two close notes beating against each other, like the pea in a referee's whistle. */
export function whistle(out: Speaker, at: number, ms: number) {
  out.tone({ from: 2150, to: 2080, ms, gain: 0.11, wave: 'square', at })
  out.tone({ from: 2192, to: 2125, ms, gain: 0.11, wave: 'square', at })
}

/** For the one who scored or won. */
export function cheer(out: Speaker, at = 60) {
  out.noise({ pitch: 700, to: 1100, q: 0.6, ms: 1500, gain: 0.55, rise: 260, at })
  out.noise({ pitch: 1900, to: 2300, q: 1.2, ms: 1200, gain: 0.22, rise: 320, at })
  ;[523, 659, 784, 1047].forEach((note, i) => out.tone({ from: note, ms: 170, gain: 0.16, wave: 'triangle', at: at + i * 85 }))
}

/** For the one who let it in. */
export function groan(out: Speaker) {
  out.noise({ pitch: 520, to: 300, q: 1.4, ms: 800, gain: 0.35, rise: 160, at: 60 })
  out.tone({ from: 330, to: 208, ms: 480, gain: 0.14, wave: 'triangle', at: 120 })
}
