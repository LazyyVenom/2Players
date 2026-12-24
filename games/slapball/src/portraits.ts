import { CAST } from './cast.ts'
import type { Look } from './cast.ts'
import { INK, torso } from './parts.ts'

const put = (x: number, y: number, scale: number, turn: number, body: string) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`

const arm = (d: string, who: Look) =>
  ['none', INK, who.limb + 5, who.skin, who.limb].reduce<string>((out, v, i, all) =>
    i % 2 ? `${out}<path d="${d}" fill="none" stroke="${v}" stroke-width="${+all[i + 1]! * 2.2}" stroke-linecap="round"/>` : out, '')

const portrait = (who: Look) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" aria-hidden="true">
${arm('M103 200C48 196 34 150 52 96', who)}
${put(52, 72, 2, -8, who.hand)}
${arm('M140 200C196 194 208 150 190 104', who)}
${put(120, 304, 2.2, 0, torso(0, who.build))}
${put(122, 142, 2.2, 0, who.head('calm'))}
${put(190, 84, 2, 10, who.hand)}
</svg>`

/** One picture per character, in the order of slapballMeta.characters. They use no ids. */
export const portraits: string[] = CAST.map(portrait)
