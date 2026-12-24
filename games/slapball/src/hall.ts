import { INK, PAPER, RED } from './parts.ts'
import { BAR_RISE, BAR_Y, FLOOR } from './state.ts'

// Everything behind the players stays pale, greyed and close in value, and nothing here is
// outlined, so the ink and full-strength colour in front of it always win.
const WALL = '#d3cfc1'
const DADO = '#bfc8bd'
const RUNG = '#c9c2af'
const WOOD = '#c0b7a2'
const WOOD_DARK = '#b1a78f'
const PALE = '#dedacd'
const FLOOR_BLUE = '#4c80b4'
const TAPE_YELLOW = '#b3b07a'
const TAPE_WHITE = '#9db9d2'
const TAPE_RED = '#8c7690'

// Rungs in an old gym are never quite level.
const WONK = [0.8, -0.6, 0.2, 1.1, -0.9, 0.4, -0.3, 0.9, -1.1, 0.5, 0, -0.7]

const bars = (x: number, w: number) => {
  let out = ''
  for (let i = 0; i < 11; i++) {
    const y = 74 + i * 24
    const d = WONK[(i + x) % 12]!
    out += `<path d="M${x} ${y + d}L${x + w} ${y - d}l0 7L${x} ${y + d + 7}z" fill="${RUNG}"/>`
  }
  for (const u of [x - 4, x + w / 2 - 4, x + w - 5]) {
    out += `<path d="M${u} 60l9 -1L${u + 10} 352h-10z" fill="${WOOD}"/>`
  }
  return out
}

/** The whole static scene, 960 by 480 with its origin at the top left. */
export const hall = `
<rect width="960" height="480" fill="${WALL}"/>
<g transform="translate(0 -44)">
<path d="M0 288L960 285V354H0Z" fill="${DADO}"/>
<path d="M0 286L960 283V288L0 291Z" fill="#aab8aa"/>
${bars(92, 150)}${bars(256, 138)}${bars(574, 142)}${bars(730, 146)}
<path d="M419 38L425 38L428 262L420 262Z" fill="${RUNG}"/><path d="M416 258h15l1 18h-18z" fill="${WOOD_DARK}"/>
<path d="M534 37L540 37L538 236L532 236Z" fill="${RUNG}"/><path d="M528 232h14l1 18h-17z" fill="${WOOD_DARK}"/>
<g transform="translate(-432 -12)">
<path d="M446 122L515 119L517 187L447 190Z" fill="${PALE}"/>
<path d="M446 122L515 119L517 187L447 190Z" fill="none" stroke="${WOOD_DARK}" stroke-width="4"/>
<path d="M466 139C474 130 494 131 494 144C494 156 474 163 467 175L497 173" fill="none" stroke="#bb8f85" stroke-width="7" stroke-linejoin="bevel"/>
</g>
<path d="M922 118C938 117 951 129 950 146C950 162 937 173 921 172C905 172 893 160 894 144C895 129 906 118 922 118Z" fill="${PALE}" stroke="${WOOD_DARK}" stroke-width="5"/>
<path d="M922 129L922 146L935 153" fill="none" stroke="#8f8876" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
<g fill="${WOOD}"><path d="M590 304L700 302L708 354H583Z"/><path d="M596 278L695 276L699 299L592 301Z"/></g>
<path d="M592 262C604 257 686 256 698 261L700 275L590 277Z" fill="${PALE}"/>
<path d="M612 286h20M660 285h18M606 322h24M664 321h22" stroke="#9f957e" stroke-width="4" stroke-linecap="round"/>
<g fill="${WOOD}"><path d="M262 318L404 316L405 326L261 328Z"/><path d="M274 327h9l-2 27h-9zM384 326h9l3 28h-9z"/></g>
<path d="M300 317C299 303 303 297 316 296L336 295C346 296 349 304 348 316Z" fill="#c09a8f"/>
<path d="M314 297C315 287 332 286 334 296" fill="none" stroke="#a58478" stroke-width="3.5"/>
<path d="M366 316L367 298L371 293L376 293L379 298L379 316Z" fill="#a3b3bf"/>
<path d="M0 351L960 349V361L0 362Z" fill="#a1977f"/>
</g>
<g transform="matrix(1 0 0 1.37 0 -177.5)">
<path d="M0 361.5L960 360V480H0Z" fill="${FLOOR_BLUE}"/>
<path d="M0 361.5L960 360V365L0 367Z" fill="#42739f"/>
<path d="M0 453L960 448V454L0 459Z" fill="${TAPE_YELLOW}"/>
<path d="M478 361L482 361L485 480L477 480Z" fill="${TAPE_WHITE}"/>
<g fill="none" stroke-width="3.2">
<path d="M394 361C372 372 366 384 392 396C428 412 534 412 570 395C594 383 588 371 566 361" stroke="${TAPE_WHITE}"/>
<path d="M0 392C120 392 250 402 262 422C270 440 226 462 170 480M960 390C842 391 710 402 698 422C690 440 734 462 790 480" stroke="${TAPE_YELLOW}"/>
<path d="M0 379C150 377 318 392 338 418C348 440 316 462 282 480M960 377C810 376 642 392 622 418C612 440 644 462 678 480" stroke="${TAPE_WHITE}" stroke-width="2.6" stroke-dasharray="24 18"/>
</g>
<path d="M159 361L164 361L72 480L62 480ZM796 361L801 361L897 480L887 480Z" fill="${TAPE_RED}"/>
<path d="M302 361L307 361L352 406L638 403L653 361L658 361L641 407L350 410Z" fill="${TAPE_RED}"/>
</g>`

const band = (x0: number, y0: number, x1: number, y1: number, n: number) => {
  let out = ''
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n
    out += `<path d="M${x0 + (x1 - x0) * a} ${y0 + (y1 - y0) * a}L${x0 + (x1 - x0) * b} ${y0 + (y1 - y0) * b}" stroke="${i % 2 ? PAPER : RED}" stroke-width="8"/>`
  }
  return out
}

// Drawn from the same numbers the ball collides with, so the two cannot disagree.
const postTop = BAR_Y - FLOOR - 2
const wallTop = postTop - BAR_RISE + 1

/** Right-hand goal frame. Origin is the foot of the wall; the mouth is at x = -72. */
export const goalFrame = `
<path d="M-71 0L-72 ${postTop}L0 ${wallTop}" fill="none" stroke="${INK}" stroke-width="13" stroke-linejoin="round" stroke-linecap="square"/>
${band(-71, 1, -72, postTop, 7)}${band(-72, postTop + 1, 0, wallTop + 1, 3)}
<path d="M-84 2L-58 1L-57 8L-85 9Z" fill="${INK}"/>`
