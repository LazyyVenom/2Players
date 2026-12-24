import { BLUE, GREEN, INK, PAPER, RED, YELLOW, line, shape } from './parts.ts'
import type { Build } from './parts.ts'

const SKIN_A = '#a5613c'
const SKIN_B = '#efb98f'
const SKIN_C = '#83492f'
const SKIN_D = '#f6cbb2'
const SKIN_E = '#bd7a48'
const SKIN_F = '#dba878'
const HAIR = '#8a3a1c'

export type Mood = 'calm' | 'yell' | 'glum'
export const MOODS: readonly Mood[] = ['calm', 'yell', 'glum']

const mouthA: Record<Mood, string> = {
  calm: `<path d="M8 11.5L15.5 10" ${line(2.4)}/>`,
  yell: `<path d="M4 8.5L17 6.5L15.5 15.5L7 16.5Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M7 9.3L15.3 8L15 10.4L7.4 11.4Z" fill="${PAPER}"/>`,
  glum: `<path d="M7 14C9 10.5 12 10 15.5 12" ${line(2.4)}/>`,
}
const browA: Record<Mood, string> = {
  calm: 'M4 -8.5L14.5 -7.5',
  yell: 'M3 -9.5L14.5 -5.5',
  glum: 'M4 -5.5L14 -9.5',
}

/** Flat-top, sweatband, moustache, jaw like a drawer. */
const headA = (mood: Mood) => `
<path d="M-7 13L-9 24Q0 32 8 24L6 15" fill="${SKIN_A}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
${shape('M-17 -13C-18 -2 -17 8 -13 14C-9 19 1 21 9 20C15 19 17 15 16 10L16 5L22 3C25 1 23 -3 17 -7L15 -14Z', SKIN_A)}
${shape('M-18 -17L-21 -36L-11 -39L-2 -36L6 -40L18 -37L16 -18Z', INK, 2)}
<path d="M-15 -33L-13 -23M-7 -34L-6 -24M3 -35L3 -25M11 -35L10 -25" stroke="#4d556b" stroke-width="1.6" stroke-linecap="round"/>
${shape('M-19 -19L17 -20.5L17.5 -12L-18.5 -10.5Z', PAPER)}
<path d="M-18.5 -14.8L17.5 -16.3" stroke="${RED}" stroke-width="2.8"/>
<path d="M-17 -10L-10 -10.5L-10.5 -1L-14 3Z" fill="${INK}"/>
<path d="M-6 -4C-11 -5 -12 3 -7 4.5" ${line(2.2)}/>
<path d="${browA[mood]}" ${line(3.4)}/>
<path d="M9.5 -3.4L10.2 -.6" ${line(3.2)}/>
<path d="M4 8.5C6 3.5 11 3 14 4.5C17 4 19.5 5.5 20.5 8C16 7 15 9 12 8.4C9 7.6 7 9.8 4 8.5Z" fill="${INK}"/>
${mouthA[mood]}`

const mouthB: Record<Mood, string> = {
  calm: `<path d="M5 13C8 14.5 10.5 14 13 11.5" ${line(2.2)}/>`,
  yell: `<path d="M3 9.5C7 11 11 10 14 7.5C15.5 12 13 18 8.5 18C5 18 3 14 3 9.5Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M6 15.5C8 13.6 10.5 13.8 12 15C10.5 17.4 7.5 17.6 6 15.5Z" fill="${RED}"/>`,
  glum: `<path d="M5 14.5C6.5 11.5 9.5 11 12.5 13" ${line(2.2)}/>`,
}
const pupilB: Record<Mood, string> = {
  calm: 'M10 -5L10.1 -3', yell: 'M11 -5.6L11.2 -2.6', glum: 'M9 -1.8L9.2 -.4',
}

/** Topknot, taped sports specs, a nose that arrives first. */
const headB = (mood: Mood) => `
<path d="M-6 12L-6 24Q0 32 6 24L5 16" fill="${SKIN_B}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
${shape('M-9 -27C-17 -28 -20 -36 -15 -42C-10 -48 0 -46 2 -40C4 -34 0 -28 -5 -26Z', HAIR)}
<path d="M-14 -37C-11 -41 -6 -41 -3 -38" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
${shape('M-15 -8C-16 4 -12 13 -5 18C0 21 7 21 11 18C14 15 14 10 13 7L27 4C29 2 27 0 24 -1.5L14 -7L12 -17L-10 -18Z', SKIN_B)}
${shape('M-19 5C-22 -8 -19 -21 -8 -25C2 -28 13 -24 15 -14C8 -17 1 -16 -4 -13C-6 -7 -8 -2 -10 2C-12 6 -16 8 -19 5Z', HAIR)}
<path d="M-12 -28L-1 -28.6L-.5 -24.5L-11 -23.5Z" fill="${RED}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
<path d="M-17 -5L3 -4.6" stroke="${INK}" stroke-width="3.4"/>
<path d="M2.5 -5C3 -10 7 -11.4 11 -10.6C15.5 -9.8 17 -6 16 -2C15 2 10.5 3 7 2C3.6 1 2.3 -1.6 2.5 -5Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.6"/>
<path d="${pupilB[mood]}" ${line(3.4)}/>
${mood === 'yell' ? `<path d="M4 -14.5L13 -14" ${line(2.4)}/>` : mood === 'glum' ? `<path d="M4 -12L13 -15.5" ${line(2.4)}/>` : ''}
<path d="M-7 2C-11 1 -11 8 -6.5 8" ${line(2)}/>
${mouthB[mood]}`

const HAIR_C = '#f3efe6'

/** Seventy-one, a cloud of white curls, one eyebrow permanently raised. */
const headC = (mood: Mood) => `
<path d="M-7 13L-8 24Q0 32 7 24L5 16" fill="${SKIN_C}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
${shape('M-14 -12C-16 0 -15 10 -9 16C-3 21 7 21 11 17C15 14 16 10 14 6L18 3C21 0 20 -4 15 -6L13 -18Z', SKIN_C)}
${shape('M-12 9A7 7 0 0 1 -20 -2A8 8 0 0 1 -24 -15A9 9 0 0 1 -20 -29A9 9 0 0 1 -7 -38A9 9 0 0 1 8 -37A8 8 0 0 1 18 -27A6.5 6.5 0 0 1 16 -15C11 -13 8 -18 3 -14C0 -11 -4 -13 -6 -8C-7 -3 -8 4 -12 9Z', HAIR_C)}
<path d="M-17 -15C-14 -19 -10 -18 -9 -14M-10 -28C-6 -32 -1 -30 -1 -26M6 -26C9 -29 13 -27 12 -23M-17 -4C-15 -7 -12 -7 -11 -4" ${line(1.7)}/>
<circle cx="-7" cy="9.5" r="3.2" fill="${YELLOW}" stroke="${INK}" stroke-width="1.8"/>
<path d="M5.5 -4.5C8 -7 12 -6.5 13.5 -4C12 -1.5 8 -1.5 5.5 -4.5Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
<path d="${{ calm: 'M10.5 -4.5L10.6 -3.5', yell: 'M11 -5L11.2 -3', glum: 'M9 -3.5L9.2 -3' }[mood]}" ${line(3.2)}/>
<path d="${{ calm: 'M4 -10C7 -13 11 -12.5 13.5 -10.5', yell: 'M4 -11.5L13.5 -8', glum: 'M4 -8.5L12.5 -11.5' }[mood]}" ${line(2.8)}/>
<path d="M1 5C2.5 7 2.5 9 1.5 11M3 .5L6 1.2" ${line(1.5)}/>
${{
  calm: `<path d="M6 12.5C9 12.8 12 11.5 13.5 9" ${line(2.4)}/>`,
  yell: `<path d="M4.5 9.5L14 7.5C15 12 12 17 8.5 16.8C5.5 16.5 4.2 13 4.5 9.5Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M6 10.5L13 9.1L13 11L6.5 12.2Z" fill="${PAPER}"/>`,
  glum: `<path d="M6 14C8 11 11 10.5 13.5 12" ${line(2.4)}/>`,
}[mood]}`

const GINGER = '#d9702e'

/** Bald on top, with all of it relocated to the beard. */
const headD = (mood: Mood) => `
${shape('M-18 -8C-20 -26 -10 -34 0 -34C11 -34 18 -26 17 -13L17 -8L22 -5C26 -2 25 4 20 5L15 6L10 18L-12 18C-17 10 -17 0 -18 -8Z', SKIN_D)}
<path d="M-9 -29C-6 -31.5 -2 -32 1 -31.5" fill="none" stroke="${PAPER}" stroke-width="2.2" stroke-linecap="round"/>
${shape('M-15 -9C-12 -6 -11 -1 -10 3C-6 6 -2 6 2 4C6 1 10 2 13 4C16 3 20 4 23 7C25 13 21 18 19 19C19 25 13 28 9 26C6 31 -2 31 -5 27C-11 29 -16 24 -15 19C-21 15 -20 7 -18 3C-20 -2 -19 -7 -15 -9Z', GINGER)}
<path d="M-9 13L-8 19M0 17L.5 23M9 17L8 21M-14 6L-14.5 10" ${line(1.8)}/>
<path d="M-7 -5C-12 -7 -13 2 -8 3.5" fill="${SKIN_D}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
<path d="${{ calm: 'M4 -9.5C7 -12.5 12 -12.5 15 -10', yell: 'M3 -13L15 -9', glum: 'M3 -9L14 -13.5' }[mood]}" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
<path d="${{ calm: 'M4 -9.5C7 -12.5 12 -12.5 15 -10', yell: 'M3 -13L15 -9', glum: 'M3 -9L14 -13.5' }[mood]}" fill="none" stroke="${GINGER}" stroke-width="2.8" stroke-linecap="round"/>
<path d="M10.5 -4.5L10.8 -2.3" ${line(3.4)}/>
${{
  calm: `<path d="M7 10.5C10 12.5 14 12 17 9.5" ${line(2.6)}/>`,
  yell: `<path d="M5 8.5L18 7.5C19 13 16 18.5 11.5 18.5C7.5 18.5 5 13.5 5 8.5Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 15.8C10 14 13 14 14.5 15.3C13 17.5 10 17.7 8.5 15.8Z" fill="${RED}"/>`,
  glum: `<path d="M7 13C9.5 10 14 10 17 12.5" ${line(2.6)}/>`,
}[mood]}`

const TEAL = '#2a8f97'

/** Swimming cap with a fin on it, goggles, chin strap done up. */
const headE = (mood: Mood) => `
<path d="M-6 12L-6 24Q0 32 5 24L4 15" fill="${SKIN_E}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
${shape('M-15 -8C-16 4 -12 14 -5 18C1 21 8 20 11 16C14 13 14 9 13 6L17 3.5C19.5 1 18 -3 14 -5L13 -16Z', SKIN_E)}
${shape('M-4 -30C-9 -37 -15 -41 -23 -42C-20 -36 -19 -30 -17 -22Z', TEAL)}
${shape('M-13 6C-21 0 -22 -15 -16 -24C-9 -34 6 -34 12 -26C15 -23 16 -19 16 -14C9 -16 1 -15 -3 -12C-5 -6 -8 2 -13 6Z', TEAL)}
<path d="M-17 -13C-12 -23 1 -26 14 -20" fill="none" stroke="${PAPER}" stroke-width="3.4" stroke-linecap="round"/>
<path d="M-12 5C-9 12 -4 17 2 19.5" ${line(2.2)}/>
<path d="M-18 -7L4 -5.5" ${line(3.2)}/>
<path d="M3 -6C3 -11 8 -12 12 -11C17 -10 18 -6 17 -3C15.5 .5 10 1 6.5 0C4 -1 3 -3.5 3 -6Z" fill="#bfe0dc" stroke="${INK}" stroke-width="2.8"/>
<path d="${{ calm: 'M11 -6L11.1 -4.5', yell: 'M12 -7L12.2 -3.8', glum: 'M10 -3.5L10.2 -2.6' }[mood]}" ${line(3.4)}/>
<path d="M2 5.5h.1M5.5 7.5h.1M.5 9h.1" ${line(2)}/>
${{
  calm: `<path d="M6 12.5C8.5 13.5 11 12.5 12.5 10.5" ${line(2.3)}/>`,
  yell: `<path d="M5 10.5C5 7.5 13 6.5 13.5 9.5C14 14 12 17 9 17C6.5 17 5 14 5 10.5Z" fill="${INK}" stroke="${INK}" stroke-width="2"/><path d="M6.8 9.8L12 9L12 10.8L7.2 11.5Z" fill="${PAPER}"/>`,
  glum: `<path d="M6 14C7 11.5 10.5 11 12.5 13" ${line(2.3)}/>`,
}[mood]}`

const PURPLE = '#6d4f9c'

/** Long chin, half asleep, wearing a time-trial helmet indoors. */
const headF = (mood: Mood) => `
<path d="M-7 14L-7 24Q0 32 5 24L4 18" fill="${SKIN_F}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
${shape('M-13 -10C-14 2 -11 12 -5 18C-1 23 7 25 11 22C14 20 14 15 13 9L18 6.5C20.5 4.5 19 1.5 17 -1L14 -7L13 -17Z', SKIN_F)}
<path d="M-12 -9L-6 -9.5L-7 2L-10 4Z" fill="${INK}"/>
${shape('M19 -11C18 -26 9 -35 -5 -34C-18 -33 -30 -24 -40 -11C-31 -9 -21 -10 -14 -7L-4 -10Z', PURPLE)}
<path d="M12 -26C1 -29 -13 -25 -27 -14" fill="none" stroke="${PAPER}" stroke-width="4" stroke-linecap="round"/>
<path d="M11 -18L2 -18.5M-4 -17L-13 -14.5" ${line(2.6)}/>
<path d="M-8 -8C-7 4 -4 13 2 20M2 -10C1 -2 -2 4 -5 8" ${line(2)}/>
${{
  calm: `<path d="M5.5 -4L14.5 -4.5C14 .5 7 1 5.5 -4Z" fill="${PAPER}"/><path d="M5 -4L15 -4.6" ${line(2.8)}/><path d="M11 -3.5L11.1 -2" ${line(3)}/>`,
  yell: `<path d="M5.5 -4C6 -9 14 -9.5 14.5 -4.5C14 .5 7 1 5.5 -4Z" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><path d="M11.5 -5L11.6 -3" ${line(3.2)}/>`,
  glum: `<path d="M5.5 -2.5L14 -6C14.5 0 7 2 5.5 -2.5Z" fill="${PAPER}"/><path d="M5 -2.3L14.5 -6.2" ${line(2.8)}/><path d="M10.5 -2.5L10.6 -1.5" ${line(3)}/>`,
}[mood]}
${{
  calm: `<path d="M5 14.5L12.5 13.5" ${line(2.4)}/>`,
  yell: `<path d="M4.5 11L13 9.5C14.5 14 12.5 19.5 9 19.5C6 19.5 4.5 15 4.5 11Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 12L12 11L12.2 12.8L6.9 13.7Z" fill="${PAPER}"/>`,
  glum: `<path d="M5 16.5C6.5 13.5 10 13 12.5 14.5" ${line(2.4)}/>`,
}[mood]}`

const LEATHER = '#cf9a45'
const CORAL = '#ea8f7c'
const ORANGE = '#ee7f2f'

const handA = `${shape('M-9 17L-11 6C-16 2 -20 -2 -19 -6C-17 -9 -13 -6 -11 -3L-12 -14C-12 -19 -6 -19 -5.5 -15L-5 -18C-4 -23 2 -22 2 -17L3 -16C5 -20 10 -19 9.5 -14L9.6 -11C12 -14 16 -12 15.5 -8L13 4C12 9 10 12 9 17Z', SKIN_A)}
<path d="M-11.5 -3.5L14 -5L13 4.5L-11 6Z" fill="${PAPER}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
<path d="M-9.6 9L10.5 8.5L9 17.5L-9 17.5Z" fill="${PAPER}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
<path d="M-11 1.5L13.5 -.5M-9.5 13L9.5 12.6M-5.3 -14L-4.8 -7M2.3 -15.5L2.6 -7.5M9.4 -11L8.8 -7" ${line(1.7)}/>`

const handB = `${shape('M-10 9C-13 6 -20 3 -20 -3C-19 -8 -14 -6 -11 -2L-13 -13C-13 -20 -6 -20 -5 -15C-5 -23 3 -23 3.5 -16C6 -21 12 -19 11 -12C15 -14 18 -10 16 -5L12 9Z', GREEN)}
<path d="M-8 -1C-4 -4 6 -5 11 -2C11 3 9 6 6 6.5L-5 7C-7.5 5 -8.5 2 -8 -1Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
<path d="M-11 9L12.5 8L11 18L-9.5 18.5Z" fill="${YELLOW}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M-5 -14L-4.6 -7M3.4 -15L3.4 -8M11 -12L9.8 -7M-1 9L-1 18" ${line(1.7)}/>`

/** Work gloves with a flared cuff. */
const handC = `${shape('M-10 9C-14 6 -19 3 -20 -2C-20 -6 -15 -6 -12 -2L-13 -13C-13 -18 -7 -18 -6 -14L-6 -17C-5 -22 1 -22 2 -17L3 -17C5 -21 10 -20 10 -15L10 -12C13 -14 16 -11 15.5 -7L12 9Z', LEATHER)}
<path d="M-8 -3L10 -4L9 5L-7 6Z" fill="#a87328"/>
${shape('M-10 8L12 7L17 18.5L-15 19.5Z', PAPER, 2.4)}
<path d="M-12.5 14L14.5 13" stroke="${BLUE}" stroke-width="3.2"/>
<path d="M-5.8 -13L-5.4 -7M2.3 -16L2.5 -8M9.5 -11L9 -7" ${line(1.7)}/>`

/** Oven gloves, quilted. */
const handD = `${shape('M-11 11C-17 9 -22 3 -21 -3C-20 -8 -14 -7 -11 -3C-13 -14 -8 -22 1 -22C11 -22 15 -14 13 -4L12 11Z', CORAL)}
<path d="M-9 -9L2 -20M-10 2L12 -17M-4 9L13 -7M7 9L12 4M-7 -15L12 6M-10 -4L3 10M2 -20L13 -8" fill="none" stroke="${PAPER}" stroke-width="1.7"/>
<path d="M-11 11C-17 9 -22 3 -21 -3C-20 -8 -14 -7 -11 -3C-13 -14 -8 -22 1 -22C11 -22 15 -14 13 -4L12 11" ${line(2.6)}/>
${shape('M-12.5 10L13.5 9L13 18.5L-12 19Z', BLUE, 2.4)}`

/** Training paddles, strapped on over the fingers. */
const handE = `${shape('M-10 -10L-10 -18C-9 -22 -4 -22 -4 -18L-3 -20C-2 -25 4 -25 4 -20L5 -18C7 -22 11 -20 11 -16L11 -8L8 18L-7 18Z', SKIN_E)}
${shape('M-15 -9C-14 -14 -9 -15 0 -15C10 -15.5 15 -14 16 -8C17 0 15 9 10 12L-8 12.5C-14 9 -16 0 -15 -9Z', ORANGE)}
<path d="M-15 -4L16 -5M-12 7L13 6.5" fill="none" stroke="${PAPER}" stroke-width="3.4"/>
<path d="M-8 1.5h.1M0 1.2h.1M8 1h.1M-5 -10h.1M5 -10.3h.1" ${line(3)}/>`

/** Fingerless cycling mitts. */
const handF = `${shape('M-9 17L-11 6C-16 2 -20 -2 -19 -6C-17 -9 -13 -6 -11 -3L-12 -15C-12 -20 -6 -20 -5.5 -16L-5 -19C-4 -24 2 -23 2 -18L3 -17C5 -21 10 -20 9.5 -15L9.6 -12C12 -15 16 -13 15.5 -9L13 4C12 9 10 12 9 17Z', SKIN_F)}
${shape('M-15 0L-11.5 -8L14.8 -9L13 5L10 18L-9 18.5L-11 6Z', PURPLE, 2.2)}
<path d="M-9 11.5L10.5 10.5" stroke="${PAPER}" stroke-width="4"/>
<path d="M-4 -3h.1M2 -3.3h.1M8 -3.6h.1" fill="none" stroke="${PAPER}" stroke-width="3.4" stroke-linecap="round"/>
<path d="M-5.3 -15L-5 -8M2.3 -16.5L2.5 -8.5M9.4 -12L9 -8.5" ${line(1.7)}/>`

export interface Look {
  skin: string
  build: Build
  /** Arm and leg thickness. */
  limb: number
  head: (mood: Mood) => string
  hand: string
}

/** Same order as slapballMeta.characters. Looks only: nothing here reaches the simulation. */
export const CAST: readonly Look[] = [
  { skin: SKIN_A, build: [12.5, 15, 13.5], limb: 4.5, head: headA, hand: handA },
  { skin: SKIN_B, build: [12, 13.5, 13], limb: 4.5, head: headB, hand: handB },
  { skin: SKIN_C, build: [11.5, 18, 15.5], limb: 5, head: headC, hand: handC },
  { skin: SKIN_D, build: [15.5, 22, 17], limb: 6.5, head: headD, hand: handD },
  { skin: SKIN_E, build: [10, 10.5, 10.5], limb: 3.8, head: headE, hand: handE },
  { skin: SKIN_F, build: [13.5, 10.5, 9.5], limb: 3.8, head: headF, hand: handF },
]
