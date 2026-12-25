import { CAST } from '../../slapball/src/cast.ts'
import { INK, PAPER, RED, YELLOW } from '../../slapball/src/parts.ts'

const [near, far] = [CAST[3]!, CAST[5]!]

const put = (x: number, y: number, scale: number, turn: number, body: string, flip = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale * flip} ${scale})">${body}</g>`

const arm = (d: string, skin: string) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${skin}" stroke-width="16" stroke-linecap="round"/>`

/** An open car from behind, 200 wide, standing on y = 0. */
const car = (fill: string) => `
<path d="M-92 -34H-54V4H-92ZM54 -34H92V4H54Z" fill="${INK}"/>
<path d="M-100 -26V-74L-84 -94H84L100 -74V-26Z" fill="${fill}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
<path d="M-92 -26V-40H92V-26Z" fill="${INK}"/>
<path d="M-90 -72L-50 -70V-54L-90 -52ZM90 -72L50 -70V-54L90 -52Z" fill="#ff6a58" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
<path d="M-23 -66H23V-49H-23Z" fill="${PAPER}" stroke="${INK}" stroke-width="4"/>
<path d="M-20 -92H-6V-72H-20ZM6 -92H20V-72H6Z" fill="${PAPER}"/>`

const flame = (x: number) => `<path d="M${x - 11} -26H${x + 11}L${x} 14Z" fill="#4db4f5"/><path d="M${x - 5} -26H${x + 5}L${x} -4Z" fill="#fff"/>`

/** Poster for the picker, 4:3. No ids inside, so it can be inlined more than once. */
export const cardArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" role="img" aria-label="Two players racing open cars through a city at sunset">
<rect width="480" height="360" fill="#eb9560"/>
<rect width="480" height="66" fill="#7a5a86"/><rect y="66" width="480" height="60" fill="#c56c6c"/>
<circle cx="252" cy="150" r="52" fill="#f9d77e"/>
<path d="M0 60H52V20H104V96H140V70H176V190H0ZM480 40H424V84H388V58H350V110H322V190H480Z" fill="#4a3f63"/>
<path d="M14 76H26V90H14ZM36 104H48V118H36ZM64 40H76V54H64ZM84 70H96V84H84ZM64 100H76V114H64ZM112 112H124V126H112ZM150 88H162V102H150ZM440 58H452V72H440ZM460 90H472V104H460ZM400 100H412V114H400ZM362 76H374V90H362ZM332 126H344V140H332Z" fill="#f6d98a"/>
<path d="M0 176H480V360H0Z" fill="#4f5f58"/>
<path d="M214 176H268L560 360H-90Z" fill="${PAPER}"/><path d="M220 176H262L530 360H-60Z" fill="#474d5e"/>
<path d="M239 184H243L246 212H236ZM234 226H248L254 274H228ZM226 292H257L268 360H214Z" fill="${PAPER}"/>
${arm('M88 250C40 232 44 190 60 160', near.skin)}${arm('M146 250C200 236 200 196 186 164', near.skin)}
${put(56, 146, 2.1, -10, near.hand)}${put(190, 150, 2.1, 12, near.hand, -1)}
${put(118, 206, 2.35, -5, near.head('yell'))}
${put(118, 346, 1.12, -4, flame(-46) + flame(46) + car(RED))}
${arm('M326 218C292 200 292 168 304 142', far.skin)}${arm('M376 218C418 204 420 170 408 142', far.skin)}
${put(302, 130, 1.8, -8, far.hand)}${put(412, 130, 1.8, 10, far.hand, -1)}
${put(352, 176, 2, 5, far.head('yell'), -1)}
${put(352, 296, 0.94, 3, car(YELLOW))}
<path d="M0 214H26M0 238H14M480 250H448M480 276H462" stroke="${PAPER}" stroke-width="6" stroke-linecap="round"/>
</svg>`
