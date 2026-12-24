import type { CSSProperties } from 'react'
import { LIMITS } from '@2p/protocol'
import { buttonClass, TextField } from '@2p/ui'
import { CharacterPicker } from './CharacterPicker.tsx'
import { games, type GameEntry } from './games.ts'
import { Link } from './router.tsx'

const preload = (game: GameEntry) => {
  // Errors surface when the game is actually opened.
  void import('./match/MatchScreen.tsx').catch(() => {})
  void game.load().catch(() => {})
}

export function Landing({ nickname, onNickname }: { nickname: string; onNickname: (name: string) => void }) {
  return (
    <div className="landing">
      <header className="landing-head">
        <h1>2Players</h1>
        <TextField
          label="Your name"
          placeholder="Player"
          value={nickname}
          maxLength={LIMITS.nickname}
          autoComplete="nickname"
          spellCheck={false}
          onChange={(e) => onNickname(e.target.value)}
        />
      </header>

      <main className="picker">
        {games.map((game) => (
          <section key={game.meta.id} className="court" aria-labelledby={`game-${game.meta.id}`}>
            <div className="court-inner" style={{ '--letters': game.meta.name.length } as CSSProperties}>
              <h2 id={`game-${game.meta.id}`}>{game.meta.name}</h2>
              <div className="court-art">
                <img src={`data:image/svg+xml,${encodeURIComponent(game.art)}`} alt="" />
              </div>
              <CharacterPicker game={game} />
              <div className="court-text">
                <p>{game.meta.tagline}</p>
                <div className="actions">
                <Link
                  className={buttonClass('solid')}
                  href={`/play/${game.meta.id}`}
                  aria-label={`Play ${game.meta.name}`}
                  onPointerEnter={() => preload(game)}
                  onFocus={() => preload(game)}
                >
                  Play
                </Link>
                <Link
                  className={buttonClass('line')}
                  href={`/play/${game.meta.id}?friend`}
                  aria-label={`Play ${game.meta.name} with a friend`}
                >
                  Play a friend
                </Link>
                </div>
              </div>
            </div>
          </section>
        ))}
      </main>

      <footer className="landing-foot">
        <p>You play the AI until another player turns up. Online matches are for people aged 18 or older.</p>
        <p>
          Matches connect you directly to your opponent, which can reveal your IP address and approximate location to
          them. <Link href="/terms">Read the terms</Link>
        </p>
      </footer>
    </div>
  )
}
