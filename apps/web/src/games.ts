import type { GameMeta, GameModule } from '@2p/engine'
import { cardArt as airHockeyArt } from '@2p/air-hockey/card'
import { airHockeyMeta } from '@2p/air-hockey/meta'
import { cardArt as streetRaceArt } from '@2p/street-race/card'
import { streetRaceMeta } from '@2p/street-race/meta'
import { cardArt as slapballArt } from '@2p/slapball/card'
import { slapballMeta } from '@2p/slapball/meta'

export interface GameEntry {
  meta: GameMeta
  /** SVG source for the picker. Everything else about a game loads when it is picked. */
  art: string
  load: () => Promise<GameModule<any, any>>
  /** SVG sources in the order of meta.characters. */
  portraits?: () => Promise<string[]>
}

const portraits = () => import('@2p/slapball/portraits').then((m) => m.portraits)

/** To add a game, add one entry here. */
export const games: GameEntry[] = [
  {
    meta: slapballMeta,
    art: slapballArt,
    load: () => import('@2p/slapball').then((m) => m.default),
    portraits,
  },
  {
    meta: airHockeyMeta,
    art: airHockeyArt,
    load: () => import('@2p/air-hockey').then((m) => m.default),
    portraits,
  },
  {
    meta: streetRaceMeta,
    art: streetRaceArt,
    load: () => import('@2p/street-race').then((m) => m.default),
    portraits,
  },
]

export const findGame = (id: string) => games.find((g) => g.meta.id === id)
