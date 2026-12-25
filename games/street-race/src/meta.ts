import { Button } from '../../../packages/engine/src/types.ts'
import type { GameMeta } from '../../../packages/engine/src/types.ts'
import { slapballMeta } from '../../slapball/src/meta.ts'

/** What the bits of Input mean here. */
export const LEFT = Button.Left, RIGHT = Button.Right, BRAKE = Button.Jump, NITRO = Button.Action

export const streetRaceMeta: GameMeta = {
  id: 'street-race',
  name: 'Street race',
  tagline: 'Race through traffic. Drift and pass close to fill your nitro.',
  width: 960,
  height: 480,
  dark: true,
  controls: [
    { button: LEFT, label: 'Left', keys: ['ArrowLeft', 'KeyA'], zone: 'left' },
    { button: RIGHT, label: 'Right', keys: ['ArrowRight', 'KeyD'], zone: 'left' },
    { button: BRAKE, label: 'Brake', keys: ['ArrowDown', 'KeyS'], zone: 'right', icon: 'down' },
    { button: NITRO, label: 'Nitro', keys: ['Space', 'ArrowUp', 'KeyW'], zone: 'right', icon: 'bolt' },
  ],
  // The hall is closed at night, so they all go for a drive.
  characters: slapballMeta.characters,
}
