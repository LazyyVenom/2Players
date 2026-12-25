import { Button } from '../../../packages/engine/src/types.ts'
import type { GameMeta } from '../../../packages/engine/src/types.ts'
import { slapballMeta } from '../../slapball/src/meta.ts'
import { H, MALLET_R, RAIL, REACH_X, W } from './table.ts'

export const airHockeyMeta: GameMeta = {
  id: 'air-hockey',
  name: 'Air hockey',
  tagline: 'Drag your mallet and knock the puck in. Keep it for 7 seconds and you lose it.',
  width: W,
  height: H,
  drag: { left: RAIL + MALLET_R, right: REACH_X, top: RAIL + MALLET_R, bottom: H - RAIL - MALLET_R },
  controls: [
    { button: Button.Left, label: 'Left', keys: ['ArrowLeft', 'KeyA'], zone: 'left' },
    { button: Button.Right, label: 'Right', keys: ['ArrowRight', 'KeyD'], zone: 'left' },
    { button: Button.Jump, label: 'Up', keys: ['ArrowUp', 'KeyW'], zone: 'right' },
    { button: Button.Action, label: 'Down', keys: ['ArrowDown', 'KeyS'], zone: 'right' },
  ],
  // The same people come to this hall, whichever game is on.
  characters: slapballMeta.characters,
}
