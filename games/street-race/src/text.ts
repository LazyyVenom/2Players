import { INK, PAPER } from './cars.ts'

type Ctx = CanvasRenderingContext2D
interface Piece { outline: HTMLCanvasElement; fill: HTMLCanvasElement; advance: number; pad: number; w: number; h: number }

const FONT = "'Archivo Variable', sans-serif"
/** Pieces are drawn at this many pixels per unit. Phones show about 1.6 of them. */
const SHARP = 2

export const fontReady = (): Promise<unknown> => document.fonts.load(`880 20px ${FONT}`).catch(() => {})

const pieces = new Map<string, Piece>()

function write(words: string, size: number, pad: number, outline: boolean) {
  const image = document.createElement('canvas'), g = image.getContext('2d')!
  const font = `880 expanded ${size}px ${FONT}`
  g.font = font
  const advance = g.measureText(words).width
  image.width = Math.ceil((advance + pad * 2) * SHARP)
  image.height = Math.ceil(size * 1.4 * SHARP)
  g.scale(SHARP, SHARP)
  g.font = font // a new size clears it
  g.lineJoin = 'round'
  g.lineWidth = Math.max(4, size * 0.14)
  g.strokeStyle = INK
  g.fillStyle = PAPER
  if (outline) g.strokeText(words, pad, size)
  else g.fillText(words, pad, size)
  return { image, advance }
}

/** Writing is slow for a browser, so each digit and word is written once and then copied. */
function piece(words: string, size: number): Piece {
  const key = `${size} ${words}`
  let p = pieces.get(key)
  if (!p) {
    const pad = size * 0.15 + 2
    const { image: outline, advance } = write(words, size, pad, true)
    p = { outline, fill: write(words, size, pad, false).image, advance, pad, w: outline.width / SHARP, h: outline.height / SHARP }
    pieces.set(key, p)
  }
  return p
}

export function text(g: Ctx, words: string, x: number, y: number, size: number, align: 'center' | 'right'): void {
  const parts = (words.match(/\d|\D+/g) ?? []).map((w) => piece(w, size))
  const wide = parts.reduce((sum, p) => sum + p.advance, 0)
  const start = x - (align === 'center' ? wide / 2 : wide)
  for (const layer of ['outline', 'fill'] as const) {
    let at = start
    for (const p of parts) {
      g.drawImage(p[layer], at - p.pad, y - size, p.w, p.h)
      at += p.advance
    }
  }
}

let sign: HTMLCanvasElement | null = null
/** The name on the signs along the road, 4 wide and 1 high. */
export function signText(): HTMLCanvasElement {
  if (sign) return sign
  sign = document.createElement('canvas')
  sign.width = 320
  sign.height = 80
  const g = sign.getContext('2d')!
  g.font = `900 78px ${FONT}`
  g.textAlign = 'center'
  g.fillStyle = INK
  g.fillText('2Players', 160, 66, 316)
  return sign
}
