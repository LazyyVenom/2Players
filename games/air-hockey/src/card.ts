import { CAST } from '../../slapball/src/cast.ts'
import { BLUE, INK, RED, YELLOW } from '../../slapball/src/parts.ts'

const [near, far] = [CAST[2]!, CAST[4]!]

const put = (x: number, y: number, scale: number, turn: number, body: string, flip = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale * flip} ${scale})">${body}</g>`

const arm = (d: string, skin: string) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="27" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${skin}" stroke-width="18" stroke-linecap="round"/>`

/** A mallet from the side: a wide foot and a knob to hold. */
const mallet = (fill: string) => `
<path d="M-46 6C-46 -12 46 -12 46 6V20C46 38 -46 38 -46 20Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
<path d="M-46 6C-46 23 46 23 46 6" fill="none" stroke="${INK}" stroke-width="5"/>
<path d="M-17 4V-26C-17 -38 17 -38 17 -26V4C17 11 -17 11 -17 4Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`

/** Poster for the picker, 4:3. No ids inside, so it can be inlined more than once. */
export const cardArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" role="img" aria-label="Two players across an air hockey table">
<rect width="480" height="360" fill="${YELLOW}"/>
<path d="M-10 60L490 24V52L-10 92Z" fill="${RED}"/>
${put(120, 138, 2.55, -6, near.head('yell'))}
${put(364, 138, 2.55, 6, far.head('yell'), -1)}
<path d="M-20 214L500 206V380H-20Z" fill="${BLUE}" stroke="${INK}" stroke-width="7"/>
<path d="M-20 238L500 230V340L-20 346Z" fill="#e6e3d8" stroke="${INK}" stroke-width="6"/>
<path d="M232 234L250 343" stroke="${RED}" stroke-width="13"/>
<path d="M-20 252C52 254 82 272 82 292C82 316 46 334 -20 336" fill="none" stroke="${RED}" stroke-width="8"/>
<path d="M500 246C420 248 392 266 392 286C392 310 430 328 500 331" fill="none" stroke="${BLUE}" stroke-width="8"/>
${arm('M60 206C44 230 66 240 98 244', near.skin)}
${arm('M424 204C444 226 420 236 392 240', far.skin)}
${put(120, 280, 1, 0, mallet(RED))}
${put(372, 274, 1, 0, mallet(YELLOW))}
${put(118, 244, 2.3, 24, near.hand)}
${put(374, 238, 2.3, -24, far.hand, -1)}
<path d="M250 292H196M246 306H208M262 279H214" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
<path d="M262 288C262 270 326 270 326 288V298C326 316 262 316 262 298Z" fill="${RED}" stroke="${INK}" stroke-width="6"/>
<path d="M262 288C262 305 326 305 326 288" fill="none" stroke="${INK}" stroke-width="4.5"/>
</svg>`
