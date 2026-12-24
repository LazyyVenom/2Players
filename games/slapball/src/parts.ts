/** Hand-drawn SVG fragments and colours shared by the game sprites and the picker card. Everything faces
 *  right. Colour is laid slightly off its outline, like a cheap two-pass print. */

export const INK = '#1d2230'
export const PAPER = '#fbf5e4'
export const RED = '#d8392b'
export const YELLOW = '#f4c20d'
export const BLUE = '#1f5fa8'
export const GREEN = '#2c7a5a'

export const line = (w: number) => `fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`
/** Fill first, a touch off register, then the outline. */
export const shape = (d: string, fill: string, w = 2.6) =>
  `<path d="${d}" fill="${fill}" transform="translate(.9 .7)"/><path d="${d}" ${line(w)}/>`

/** Half-widths of the bib at the shoulder, the middle curve and the hem. */
export type Build = readonly [shoulder: number, middle: number, hem: number]

/** Bib and shorts, origin at the feet. The pattern marks the side: a sash on the left team,
 *  checks on the right. */
export const torso = (side: 0 | 1, build: Build) => {
  const [a, m, h] = build
  const edge = (y: number) => {
    const t = (y + 57) / 32
    return +((1 - t) * (1 - t) * a + 2 * t * (1 - t) * m + t * t * h).toFixed(1)
  }
  const bib = `M${-a} -56.5Q${-m} -41 ${-h} -25L${h} -24.5Q${m} -41 ${a - 0.5} -57L5.5 -58C3 -54 -4 -54 -6 -58Z`
  const shorts = `M${1 - h} -28L${-h - 1} -12.5L-1 -11.5L1 -18L4 -11.5L${h + 1} -12.5L${h - 1} -28Z`
  let pattern = `M${1 - a} -55L${-a / 2} -57L${edge(-37)} -37L${h} -25.5L${h * 0.55} -25Z`
  if (side === 1) {
    pattern = ''
    const rows = [-51, -42.3, -33.7, -25]
    for (let r = 0; r < 3; r++) {
      const y = rows[r]!, z = rows[r + 1]!
      pattern += r % 2
        ? `M-4.4 ${y}L4.2 ${y - 0.4}L4.3 ${z}L-4.5 ${z}Z`
        : `M${-edge(y)} ${y}L-4.5 ${y - 0.3}L-4.4 ${z}L${-edge(z)} ${z}ZM4.2 ${y}L${edge(y)} ${y}L${edge(z)} ${z}L4.3 ${z}Z`
    }
  }
  return `${shape(shorts, side === 0 ? INK : PAPER, 2)}
${shape(bib, side === 0 ? RED : YELLOW)}
<path d="${pattern}" fill="${side === 0 ? PAPER : INK}"/>
<path d="${bib}" ${line(2.6)}/>`
}

export const shoe = (side: 0 | 1) => shape('M-6 -7L-7 1L13 1C14 -3 9 -4 5 -5L3 -8Z', side === 0 ? PAPER : RED, 2.2)

/** A hall ball with a pinwheel of panels, so its spin is easy to read. */
export const ball = `
<circle r="15.4" fill="#fffdf6"/>
<path d="M-1 -1C-5 -6 -5 -11 -2 -15.5C4 -16.5 9 -14 12 -10.5C7 -10 2 -6 -1 -1Z" fill="${RED}"/>
<path d="M0 1C6 -1 11 1 14.5 5C12.5 10.5 8 14 3 15.3C5 10.5 4 5 0 1Z" fill="${INK}"/>
<path d="M-1.5 1C-3 7 -7 10.5 -12 10.3C-15.5 6 -16 0 -14.5 -5C-11 -1 -6.5 1.5 -1.5 1Z" fill="${RED}"/>
<path d="M-1 -1C-5 -6 -5 -11 -2 -15M12 -10.5C7 -10 2 -6 -1 -1M0 1C6 -1 11 1 14.5 5M3 15C5 10.5 4 5 0 1M-1.5 1C-3 7 -7 10.5 -12 10.3M-14.5 -5C-11 -1 -6.5 1.5 -1.5 1" ${line(1.8)}/>
<path d="M-15.3 1C-15.6 -8 -9 -15.2 0 -15.4C9 -15.6 15.6 -8 15.3 .5C15.2 9 8 15.5 -.5 15.3C-9 15.2 -15.2 9 -15.3 1Z" ${line(2.8)}/>`
