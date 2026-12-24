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

/** Sound is on until someone turns it off. */
export const loadMuted = () => read(local, '2p.muted') === 'yes'
export const saveMuted = (muted: boolean) => write(local, '2p.muted', muted ? 'yes' : 'no')

/** null means not asked yet. A "no" lasts for the tab, a "yes" for the browser. */
export function loadAdult(): boolean | null {
  if (read(local, '2p.adult') === 'yes') return true
  return read(session, '2p.adult') === 'no' ? false : null
}
export function saveAdult(adult: boolean) {
  if (adult) write(local, '2p.adult', 'yes')
  else write(session, '2p.adult', 'no')
}

/** Position in the game's character list. Stored by id, so the list can grow. */
export function loadCharacter(meta: GameMeta): number {
  const id = read(local, `2p.character.${meta.id}`)
  return Math.max(0, meta.characters?.findIndex((c) => c.id === id) ?? 0)
}
export function saveCharacter(meta: GameMeta, index: number) {
  const id = meta.characters?.[index]?.id
  if (id) write(local, `2p.character.${meta.id}`, id)
}
