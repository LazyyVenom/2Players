import type { FormEvent } from 'react'
import { LIMITS } from '@2p/protocol'
import { Button, buttonClass, TextField } from '@2p/ui'
import { CharacterPicker } from './CharacterPicker.tsx'
import { games } from './games.ts'
import { Link } from './router.tsx'
import { loadAdult, saveAdult } from './storage.ts'

interface Props {
  nickname: string
  onNickname: (name: string) => void
  onJoin: () => void
}

export function InvitePage({ nickname, onNickname, onJoin }: Props) {
  const adult = loadAdult() === true

  function join(e: FormEvent) {
    e.preventDefault()
    saveAdult(true)
    onJoin()
  }

  return (
    <main className="invite">
      <header>
        <Link className="wordmark" href="/">
          2Players
        </Link>
      </header>
      <form onSubmit={join}>
        <h1>A friend wants to play you</h1>
        <TextField
          label="Your name"
          placeholder="Player"
          value={nickname}
          maxLength={LIMITS.nickname}
          autoComplete="nickname"
          spellCheck={false}
          onChange={(e) => onNickname(e.target.value)}
        />
        <CharacterPicker game={games[0]!} />
        {!adult && <p>Online matches are for people aged 18 or older.</p>}
        <div className="actions">
          <Button type="submit">{adult ? 'Join' : "I'm 18 or older, join"}</Button>
          <Link
            className={buttonClass('line')}
            href={`/play/${games[0]!.meta.id}`}
            onClick={() => {
              if (!adult) saveAdult(false)
            }}
          >
            {adult ? 'Play the AI instead' : "I'm under 18, play the AI"}
          </Link>
        </div>
        <p className="small">
          Joining connects you directly to your friend, which can reveal your IP address and approximate location to
          them. <Link href="/terms">Read the terms</Link>
        </p>
      </form>
    </main>
  )
}
