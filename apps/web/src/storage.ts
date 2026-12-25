import type { GameMeta } from '@2p/engine'

/** Storage throws in some private modes, so a failure just means nothing is remembered. */
function read(store: () => Storage, key: string) {
  try {
    return store().getItem(key)
  } catch {
    return null
  }
}

function write(store: () => Storage, key: string, value: string) {
  try {
    store().setItem(key, value)
  } catch {}
}

const local = () => localStorage
const session = () => sessionStorage

export const loadNickname = () => read(local, '2p.nickname') ?? ''
export const saveNickname = (name: string) => write(local, '2p.nickname', name)

/** Sound is off until someone turns it on. */
export const loadMuted = () => read(local, '2p.sound') !== 'on'
export const saveMuted = (muted: boolean) => write(local, '2p.sound', muted ? 'off' : 'on')

/** null means not asked yet. A "no" lasts for the tab, a "yes" for the browser. */
export function loadAdult(): boolean | null {
  if (read(local, '2p.adult') === 'yes') return true
  return read(session, '2p.adult') === 'no' ? false : null
}
export function saveAdult(adult: boolean) {
  if (adult) write(local, '2p.adult', 'yes')
  else write(session, '2p.adult', 'no')
}

/** For browsers that remember nothing, so the character still stays the same until the page closes. */
let picked: number | null = null

/** One choice for every game, since they share a cast. Named after the first game, where players already have one. */
const CHARACTER = '2p.character.slapball'

/** Position in the game's character list. Stored by id, so the list can grow. A new player gets a random one. */
export function loadCharacter(meta: GameMeta): number {
  const cast = meta.characters ?? []
  const id = read(local, CHARACTER)
  const saved = cast.findIndex((c) => c.id === id)
  if (saved >= 0) return saved
  if (picked === null) saveCharacter(meta, Math.floor(Math.random() * cast.length))
  return picked!
}
export function saveCharacter(meta: GameMeta, index: number) {
  picked = index
  const id = meta.characters?.[index]?.id
  if (id) write(local, CHARACTER, id)
}
