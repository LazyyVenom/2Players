import type { GameModule } from '../../../packages/engine/src/types.ts'
import { createBot } from './bot.ts'
import { draw, loadArt } from './draw.ts'
import type { Art } from './draw.ts'
import { interpolate } from './interpolate.ts'
import { airHockeyMeta } from './meta.ts'
import { createState, heads, hud, result, skip, step } from './sim.ts'
import { listen } from './sounds.ts'
import { cloneState, decode, encode, held } from './state.ts'
import type { State } from './state.ts'

export const airHockey: GameModule<State, Art> = {
  meta: airHockeyMeta,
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
  held,
  listen,
}

export default airHockey
