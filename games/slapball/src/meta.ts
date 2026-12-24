import { Button } from '../../../packages/engine/src/types.ts'
import type { GameMeta } from '../../../packages/engine/src/types.ts'

export const slapballMeta: GameMeta = {
  id: 'slapball',
  name: 'Slapball',
  tagline: 'Football with your hands up. Slap it high, kick it low.',
  width: 960,
  height: 480,
  controls: [
    { button: Button.Left, label: 'Left', keys: ['ArrowLeft', 'KeyA'], zone: 'left' },
    { button: Button.Right, label: 'Right', keys: ['ArrowRight', 'KeyD'], zone: 'left' },
    { button: Button.Jump, label: 'Jump', keys: ['ArrowUp', 'KeyW'], zone: 'right' },
    { button: Button.Action, label: 'Hit', keys: ['Space'], zone: 'right' },
  ],
  characters: [
    {
      id: 'len', name: 'Len Pruitt', title: 'Booked it for badminton',
      lore: 'Len booked Hall 2 for badminton in March and nobody else came. His racket is in the red bag on the bench, but there is usually somebody sitting on it, so he taped up his hands and started without it. He still has the receipt.',
    },
    {
      id: 'ottilie', name: 'Ottilie Crane', title: 'Has read the rules',
      lore: 'Ottilie found the rulebook propping up one corner of the vaulting box. It does allow kicking, on page nine, in a footnote. The box has wobbled ever since and she says that is a separate matter.',
    },
    {
      id: 'maud', name: 'Maud Tilley', title: 'Holds the only key',
      lore: 'Maud is seventy-one and has locked up Hall 2 every night for thirty-one years. She came in to tell Len his hour was up, and the ball landed on her. She has since stopped the clock at four, so strictly speaking his hour is not up.',
    },
    {
      id: 'gil', name: 'Gil Fenwick', title: 'Runs the tea hatch',
      lore: 'Gil plays in his oven gloves because there is always something in the oven. He has walked off eleven times to see to a tray of flapjacks. Ottilie looked it up, and it counts as a substitution.',
    },
    {
      id: 'robin', name: 'Robin Teal', title: 'Here for swimming',
      lore: 'The pool is the next building along. Robin has been coming to the wrong one for six weeks, and nobody has liked to say, because they are very good in the air. Gil dries their paddles on top of the urn.',
    },
    {
      id: 'casper', name: 'Casper Lowe', title: 'Needs a signature',
      lore: 'Casper cycled over with a parcel for Hall 2 and cannot leave until somebody signs for it. Maud will not sign until she knows what is in it, and he is not allowed to ask. He waits on the bench, on what he thinks is a cushion.',
    },
  ],
}
