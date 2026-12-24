import type { GameModule } from '../../../packages/engine/src/types.ts'
import { createBot } from './bot.ts'
import { draw, loadArt } from './draw.ts'
import type { Art } from './draw.ts'
import { interpolate } from './interpolate.ts'
import { slapballMeta } from './meta.ts'
import { createState, heads, hud, result, skip, step } from './sim.ts'
import { listen } from './sounds.ts'
import { cloneState, decode, encode } from './state.ts'
import type { State } from './state.ts'

export const slapball: GameModule<State, Art> = {
  meta: slapballMeta,
  createState,
  step,
  clone: cloneState,
  encode,
  decode,
  interpolate,
  loadArt,
  draw,
  createBot,
  hud,
  result,
  skip,
  heads,
  listen,
}

export default slapball
export { slapballMeta }
export type { Art, State }
