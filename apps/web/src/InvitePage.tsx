import { useState, type FormEvent } from 'react'
import { LIMITS } from '@2p/protocol'
import { Button, buttonClass, TextField } from '@2p/ui'
import { CharacterPicker, svgUrl, usePortraits } from './CharacterPicker.tsx'
import { games } from './games.ts'
import { Page, Panel } from './Page.tsx'
import { Link } from './router.tsx'
import { loadAdult, loadCharacter, saveAdult } from './storage.ts'

interface Props {
  nickname: string
  onNickname: (name: string) => void
  onJoin: () => void
}

export function InvitePage({ nickname, onNickname, onJoin }: Props) {
  const adult = loadAdult() === true
  const game = games[0]!
  const [character, setCharacter] = useState(() => loadCharacter(game.meta))
  const portrait = usePortraits(game)[character]

  function join(e: FormEvent) {
    e.preventDefault()
    saveAdult(true)
    onJoin()
  }

  return (
    <Page
      foot={
        <>
          Online play is 18+. Joining connects you directly to your friend, which can reveal your IP address and
          approximate location to them. <Link href="/terms">Read the terms</Link>
        </>
      }
    >
      <Panel title="A friend wants to play you" picture={portrait && svgUrl(portrait)} className="invite">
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
