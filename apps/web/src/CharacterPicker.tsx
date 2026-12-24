import { useEffect, useState } from 'react'
import type { GameEntry } from './games.ts'
import { loadCharacter, saveCharacter } from './storage.ts'

export function usePortraits(game: GameEntry): string[] {
  const [portraits, setPortraits] = useState<string[]>([])
  useEffect(() => {
    let current = true
    setPortraits([])
    // Without pictures the names still work.
    game.portraits?.().then((p) => current && setPortraits(p), () => {})
    return () => {
      current = false
    }
  }, [game])
  return portraits
}

export const svgUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** The choice is saved at once and read again when a match starts. */
export function CharacterPicker({ game, onPick, lore = true }: {
  game: GameEntry
  onPick?: (index: number) => void
  lore?: boolean
}) {
  const { meta } = game
  const [picked, setPicked] = useState(() => loadCharacter(meta))
  const portraits = usePortraits(game)

  if (!meta.characters) return null
  const chosen = meta.characters[picked]!
  return (
    <fieldset className="cast">
      <legend>Play as</legend>
      <div className="cast-row">
        {meta.characters.map((c, i) => (
          <label key={c.id} className="cast-tile">
            <input
              type="radio"
              name={`cast-${meta.id}`}
              checked={i === picked}
              aria-label={`${c.name}. ${c.title}`}
              onChange={() => {
                setPicked(i)
                saveCharacter(meta, i)
                onPick?.(i)
              }}
            />
            {portraits[i] ? <img src={svgUrl(portraits[i])} alt="" /> : <span aria-hidden="true">{c.name.split(' ')[0]}</span>}
          </label>
        ))}
      </div>
      <div className="cast-about" aria-live="polite">
        <p className="cast-name">
          <b>{chosen.name}</b> {chosen.title}
        </p>
        {lore && <p className="cast-lore">{chosen.lore}</p>}
      </div>
    </fieldset>
  )
}
