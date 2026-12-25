import { BLUE, INK, PAPER, RED, YELLOW } from '../../slapball/src/parts.ts'
import { GOAL, H, MALLET_R, PUCK_R, RAIL, W } from './table.ts'

/** Tape on the table, faded so the puck stands out. */
const RED_TAPE = '#dd8a80'
const BLUE_TAPE = '#8ca9c6'
const YELLOW_TAPE = '#dfc05a'
const TOP = '#e6e3d8'
const HOLES = '#cfccbf'

function holes(): string {
  let d = ''
  for (let x = 48; x < W - 30; x += 24) for (let y = 48; y < H - 30; y += 24) d += `M${x} ${y}h.01`
  return `<path d="${d}" stroke="${HOLES}" stroke-width="3.4" stroke-linecap="round"/>`
}

const mouth = (side: 0 | 1) => {
  const x = side === 0 ? -2 : W - RAIL - 3
  const post = (y: number) =>
    `<rect x="${side === 0 ? 1.5 : W - RAIL - 6.5}" y="${y}" width="${RAIL + 5}" height="13" fill="${side === 0 ? RED : YELLOW}" stroke="${INK}" stroke-width="3"/>`
  return `<rect x="${x}" y="${H / 2 - GOAL}" width="${RAIL + 5}" height="${GOAL * 2}" fill="${INK}"/>${post(H / 2 - GOAL - 11)}${post(H / 2 + GOAL - 2)}`
}

/** The table from above. Everything on it that never moves. */
export const table = `
<rect width="${W}" height="${H}" fill="${INK}"/>
<path d="M4 5L956 4L956 476L5 475Z" fill="${BLUE}"/>
<rect x="${RAIL - 3}" y="${RAIL - 3}" width="${W - 2 * RAIL + 6}" height="${H - 2 * RAIL + 6}" fill="${INK}"/>
<rect x="${RAIL}" y="${RAIL}" width="${W - 2 * RAIL}" height="${H - 2 * RAIL}" fill="${TOP}"/>
<g fill="none" stroke-width="8">
<path d="M479 ${RAIL}L481 ${H - RAIL}" stroke="${RED_TAPE}"/>
<path d="M480 168C522 168 553 200 552 241C551 281 520 312 479 312C439 311 408 280 408 239C409 199 440 168 483 168.5" stroke="${BLUE_TAPE}"/>
<path d="M${RAIL} 100C104 102 162 164 162 240C162 317 103 378 ${RAIL} 380" stroke="${RED_TAPE}"/>
<path d="M${W - RAIL} 100C856 102 798 164 798 240C798 317 857 378 ${W - RAIL} 380" stroke="${YELLOW_TAPE}"/>
</g>
${holes()}
${mouth(0)}${mouth(1)}
<path d="M11 40V96M949 384V440M60 11H190M770 469H900" stroke="${PAPER}" stroke-width="4" stroke-linecap="round" opacity=".55"/>`

/** Origin in the middle. `hot` is a puck that has been going back and forth for a while. */
export const puck = (hot: boolean) => `
<circle r="${PUCK_R - 1.5}" fill="${hot ? YELLOW : RED}" stroke="${INK}" stroke-width="4"/>
<circle r="10" fill="none" stroke="${INK}" stroke-width="3"/>
<path d="M-13 -7C-11 -11 -8 -13 -4 -14.5" fill="none" stroke="${PAPER}" stroke-width="3" stroke-linecap="round"/>`

/** The mallet with whoever holds it looking up from it. `portrait` is a whole SVG picture. */
export const mallet = (side: 0 | 1, portrait: string) => `
<circle r="${MALLET_R - 2}" fill="${side === 0 ? RED : YELLOW}" stroke="${INK}" stroke-width="4"/>
<clipPath id="in"><circle r="${MALLET_R - 6}"/></clipPath>
<g clip-path="url(#in)">${portrait.replace('<svg ', `<svg x="-46" y="-51" width="92" height="92" `)}</g>`
