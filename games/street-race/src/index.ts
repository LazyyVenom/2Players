import type { GameModule } from '../../../packages/engine/src/types.ts'
import { createBot } from './bot.ts'
import { draw, heads, loadArt } from './draw.ts'
import type { Art } from './draw.ts'
import { streetRaceMeta } from './meta.ts'
import { createState, hud, result, skip, step } from './sim.ts'
import { listen } from './sounds.ts'
import { cloneState, decode, encode, interpolate } from './state.ts'
import type { State } from './state.ts'

export const streetRace: GameModule<State, Art> = {
  meta: streetRaceMeta,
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

export default streetRace
