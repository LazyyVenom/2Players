import { useEffect, useState, type FormEvent } from 'react'
import { LIMITS } from '@2p/protocol'
import { Button, buttonClass, Dialog, TextField } from '@2p/ui'
import { CharacterPicker, svgUrl, usePortraits } from './CharacterPicker.tsx'
import { games, type GameEntry } from './games.ts'
import { fillScreen } from './phone.ts'
import { Link } from './router.tsx'
import { loadCharacter } from './storage.ts'
import { usePlayers } from './usePlayers.ts'

interface Props {
  nickname: string
  onNickname: (name: string) => void
}

const preload = (game: GameEntry) => {
  // Errors surface when the game is actually opened.
  void import('./match/MatchScreen.tsx').catch(() => {})
  void game.load().catch(() => {})
}

export function Landing({ nickname, onNickname }: Props) {
  const [game, setGame] = useState(games[0]!)
  const { meta } = game
  const players = usePlayers()
  // A finger gives no warning before it taps, so the match is fetched once the page has settled.
  useEffect(() => {
    const timer = setTimeout(() => preload(game), 1200)
    return () => clearTimeout(timer)
  }, [game])
  return (
    <div className="page">
      <header className="page-head">
        <h1>2Players</h1>
        <You key={meta.id} game={game} nickname={nickname} onNickname={onNickname} />
      </header>

      <main>
        <section className="feature" aria-labelledby="game">
          <div className="feature-text">
            <h2 id="game" data-long={meta.name.length > 8 || undefined}>{meta.name}</h2>
            <p className="feature-tagline">{meta.tagline}</p>
            <p className="feature-how">Play a random stranger. If you both want a rematch, you keep playing.</p>
            <div className="actions">
              <Link
                className={buttonClass('solid')}
                href={`/play/${meta.id}`}
                aria-label={`Play ${meta.name}`}
                onPointerEnter={() => preload(game)}
                onFocus={() => preload(game)}
                onClick={() => void fillScreen(meta)}
              >
                Play
              </Link>
              <Link
                className={buttonClass('line')}
                href={`/play/${meta.id}?friend`}
                aria-label={`Play ${meta.name} with a friend`}
              >
                Play a friend
              </Link>
            </div>
          </div>
          <div className="feature-art">
            <img src={svgUrl(game.art)} alt="" />
            {players[meta.id] && <p className="feature-online">{players[meta.id]} online now</p>}
          </div>
        </section>

        {games.length > 1 && (
          <ul className="more" aria-label="Games">
            {games.map((g) => (
              <li key={g.meta.id}>
                <button type="button" aria-pressed={g === game} onClick={() => setGame(g)}>
                  <img src={svgUrl(g.art)} alt="" />
                  {g.meta.name}
                  {players[g.meta.id] && <span className="more-online">{players[g.meta.id]} online</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <footer className="page-foot">
        <p>
          Online play is 18+. You usually connect directly to your opponent, who may see your IP address and approximate
          location. <Link href="/terms">Terms</Link>{' '}
          <a href="https://github.com/LazyyVenom/2Players" target="_blank" rel="noopener">
            Star on GitHub
          </a>
        </p>
      </footer>
    </div>
  )
}

/** Name and character, out of the way until someone wants to change them. */
function You({ game, nickname, onNickname }: Props & { game: GameEntry }) {
  const [open, setOpen] = useState(false)
  const [character, setCharacter] = useState(() => loadCharacter(game.meta))
  const portrait = usePortraits(game)[character]
  const close = () => setOpen(false)
  return (
    <>
      <button type="button" className="me" onClick={() => setOpen(true)}>
        {game.meta.characters && <span className="me-picture">{portrait && <img src={svgUrl(portrait)} alt="" />}</span>}
        <span>
          <span className="me-name">{nickname.trim() || 'Player'}</span>
          <span className="me-change">Change</span>
        </span>
      </button>
      {open && (
        <Dialog title="You" onClose={close}>
          <form
            className="you"
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              close()
            }}
          >
            <TextField
              label="Your name"
              placeholder="Player"
              value={nickname}
              maxLength={LIMITS.nickname}
              autoComplete="nickname"
              spellCheck={false}
              onChange={(e) => onNickname(e.target.value)}
            />
            <CharacterPicker game={game} onPick={setCharacter} />
            <Button type="submit">Done</Button>
          </form>
        </Dialog>
      )}
    </>
  )
}
