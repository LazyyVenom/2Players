import { useState, type FormEvent } from 'react'
import { LIMITS } from '@2p/protocol'
import { Button, buttonClass, TextField } from '@2p/ui'
import { CharacterPicker, svgUrl, usePortraits } from './CharacterPicker.tsx'
import type { GameEntry } from './games.ts'
import { Page, Panel } from './Page.tsx'
import { fillScreen } from './phone.ts'
import { Link } from './router.tsx'
import { loadAdult, loadCharacter, saveAdult } from './storage.ts'

interface Props {
  game: GameEntry
  nickname: string
  onNickname: (name: string) => void
  onJoin: () => void
}

export function InvitePage({ game, nickname, onNickname, onJoin }: Props) {
  const adult = loadAdult() === true
  const [character, setCharacter] = useState(() => loadCharacter(game.meta))
  const portrait = usePortraits(game)[character]

  function join(e: FormEvent) {
    e.preventDefault()
    saveAdult(true)
    void fillScreen(game.meta)
    onJoin()
  }

  return (
    <Page
      foot={
        <>
          Online play is 18+. You connect directly to your friend, who may see your IP address and approximate
          location. <Link href="/terms">Terms</Link>
        </>
      }
    >
      <Panel title={`A friend wants to play you at ${game.meta.name}`} picture={portrait && svgUrl(portrait)} className="invite">
        <form onSubmit={join}>
          <TextField
            label="Your name"
            placeholder="Player"
            value={nickname}
            maxLength={LIMITS.nickname}
            autoComplete="nickname"
            spellCheck={false}
            onChange={(e) => onNickname(e.target.value)}
          />
          <CharacterPicker game={game} onPick={setCharacter} lore={false} />
          <div className="actions">
            <Button type="submit">{adult ? 'Join' : "I'm 18 or older, join"}</Button>
            <Link
              className={buttonClass('line')}
              href={`/play/${game.meta.id}`}
              onClick={() => {
                if (!adult) saveAdult(false)
              }}
            >
              {adult ? 'Play the AI instead' : "I'm under 18, play the AI"}
            </Link>
          </div>
        </form>
      </Panel>
    </Page>
  )
}
