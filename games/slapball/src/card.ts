import { BLUE, INK, PAPER, RED, YELLOW, ball, torso } from './parts.ts'
import { CAST } from './cast.ts'

const [left, right] = [CAST[0]!, CAST[1]!]

const arm = (d: string, skin: string) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${skin}" stroke-width="16" stroke-linecap="round"/>`

const put = (x: number, y: number, scale: number, turn: number, body: string, flip = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale * flip} ${scale})">${body}</g>`

/** Poster for the picker, 4:3. No ids inside, so it can be inlined more than once. */
export const cardArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" role="img" aria-label="Two players reaching for a ball in a sports hall">
<rect width="480" height="360" fill="${BLUE}"/>
<path d="M-10 262L490 196V228L-10 296Z" fill="${YELLOW}"/>
<path d="M208 -10L246 -10L300 370L254 370Z" fill="${PAPER}"/>
<path d="M-10 58C120 40 226 120 206 216C196 270 150 330 90 372" fill="none" stroke="${RED}" stroke-width="20"/>
<path d="M490 18C400 30 330 90 344 170C352 236 420 280 490 290" fill="none" stroke="${PAPER}" stroke-width="9" stroke-dasharray="44 26"/>
${arm('M88 292C26 270 40 200 84 150', left.skin)}
${arm('M398 296C464 280 452 214 432 172', right.skin)}
${put(86, 140, 2.5, 14, left.hand)}
${put(428, 162, 2.5, -10, right.hand, -1)}
${arm('M138 292C212 280 214 220 200 168', left.skin)}
${arm('M346 296C278 286 284 230 304 186', right.skin)}
${put(112, 420, 2.7, 4, torso(0, left.build))}
${put(372, 424, 2.7, -4, torso(1, right.build), -1)}
${put(112, 236, 2.7, -8, left.head('yell'))}
${put(372, 246, 2.7, 8, right.head('yell'), -1)}
${put(204, 152, 2.7, 16, left.hand)}
${put(300, 176, 2.7, -14, right.hand, -1)}
${put(250, 66, 2.6, 24, ball)}
</svg>`
