import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Button as Bit,
  createAiSession,
  createOnlineSession,
  type GameMeta,
  type GameModule,
  type MatchSession,
  type MatchView,
} from '@2p/engine'
import { LIMITS } from '@2p/protocol'
import { Button, ChatBubbles, ChatPanel, Scoreboard, TouchControls, type TouchButton } from '@2p/ui'
import { findGame } from '../games.ts'
import { Link } from '../router.tsx'
import { loadCharacter } from '../storage.ts'
import { InviteDialog, ProblemDialog } from './dialogs.tsx'
import type { Intent } from './flow.ts'
import { Pitch } from './Pitch.tsx'
import { Results } from './Results.tsx'
import { Status } from './Status.tsx'
import { useMatch } from './useMatch.ts'
import { useMedia, useVisibleHeight } from './useMedia.ts'

const ICONS: Record<number, TouchButton['icon']> = { [Bit.Left]: 'left', [Bit.Right]: 'right' }

const touchButtons = (meta: GameMeta): TouchButton[] =>
  meta.controls.map((c) => ({ value: c.button, label: c.label, zone: c.zone, icon: ICONS[c.button] }))

export default function MatchScreen(props: { gameId: string; start: Intent; nickname: string }) {
  const { state, dispatch, chat, setAdult, askRematch } = useMatch(props)
  const entry = findGame(state.gameId)!
  const { meta } = entry
  const { phase, match } = state
  const online = match !== null
  const [character] = useState(() => loadCharacter(meta))

  const [game, setGame] = useState<GameModule<any, any> | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => {
    let current = true
    setGame(null)
    entry.load().then(
      (g) => current && setGame(g),
      () => current && setLoadFailed(true),
    )
    return () => {
      current = false
    }
  }, [entry])
  if (loadFailed) throw new Error('The game did not load')

  const session = useRef<MatchSession | null>(null)
  const touchMask = useRef(0)
  const [view, setView] = useState<MatchView | null>(null)
  const { matchNo } = state
  const matchSeed = useMemo(() => match?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!, [matchNo])
  // Reported straight from the session, so a new match can never inherit the last one's result.
  function onView(next: MatchView) {
    setView(next)
    if (next.result) {
      dispatch({ type: 'finished', matchNo, outcome: { winner: next.result.winner, score: next.hud.score } })
    }
  }

  const touch = useMedia('(any-pointer: coarse)')
  const portraitPhone = useMedia('(orientation: portrait) and (max-width: 600px) and (pointer: coarse)')
  const [upright, setUpright] = useState(false)
  const askToRotate = portraitPhone && !upright

  // The first AI match waits for the invite dialog, since the player opened that and not the match.
  const running = phase === 'online' || (phase === 'ai' && !askToRotate && !(state.inviteOpen && matchNo === 1))

  const [chatOpen, setChatOpen] = useState(false)
  const chatBeside = useMedia('(min-width: 1000px) and (min-height: 501px), (orientation: portrait)')
  const chatInput = useRef<HTMLInputElement>(null)
  const visible = useVisibleHeight(online && chatOpen && !chatBeside)
  const [readUpTo, setReadUpTo] = useState(0)
  const lastId = chat.lines.at(-1)?.id ?? 0
  const chatShown = online && (chatBeside || chatOpen)
  useEffect(() => {
    if (!online) {
      setChatOpen(false)
      setReadUpTo(0)
    } else if (chatShown) setReadUpTo(lastId)
  }, [online, chatShown, lastId])
  const unread = chat.lines.filter((l) => l.from === 'them' && l.id > readUpTo).length

  useEffect(() => {
    if (!online) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || (e.target !== document.body && e.target !== document.documentElement)) return
      e.preventDefault()
      setChatOpen(true)
      requestAnimationFrame(() => chatInput.current?.focus())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [online])

  // Online matches have already had their 3-2-1, so the game's own is not shown on top of it.
  const banner = running && !state.outcome && !(online && /^\d$/.test(view?.hud.banner ?? '')) ? view?.hud.banner : null

  const mySide = match?.side ?? 0
  const themName = match?.opponent ?? 'AI'
  const names = mySide === 0 ? ['You', themName] : [themName, 'You']
  const score = view?.hud.score ?? [0, 0]

  return (
    <main
      className="match"
      data-online={online || undefined}
      data-touch={touch || undefined}
      style={{ '--ratio': meta.width / meta.height } as CSSProperties}
    >
      <h1 className="ui-sr">
        {meta.name}, you against {online ? themName : 'the AI'}
      </h1>
      <Link className="match-leave" href="/">
        Leave
      </Link>

      <div className="stage-area">
        <div className="stage">
          <Scoreboard
            left={{ name: names[0]!, score: score[0] }}
            right={{ name: names[1]!, score: score[1] }}
            secondsLeft={view?.hud.secondsLeft ?? 0}
          />
          <div className="pitch">
            {game && (
              <Pitch
                key={matchNo}
                game={game}
                running={running}
                create={(canvas) =>
                  match
                    ? createOnlineSession({ game, canvas, peer: match.peer, side: match.side, seed: matchSeed, character })
                    : createAiSession({ game, canvas, seed: matchSeed, character })
                }
                onSession={(s) => {
                  session.current = s
                  // A thumb held down through the countdown counts from the first moment.
                  s?.setTouchInput(touchMask.current)
                }}
                onView={onView}
              />
            )}
            {banner && <p className="pitch-banner">{banner}</p>}
            {phase === 'countdown' && (
              <div className="pitch-board countdown" role="status">
                <p>
                  {state.rematch === 'agreed' ? 'Rematch against' : 'Opponent found:'} {themName}
                </p>
                <strong key={state.count}>{state.count}</strong>
              </div>
            )}
            {phase === 'online' && view?.paused && (
              <div className="pitch-board" role="status">
                <p>Waiting for {themName}. The match ends if they are away for 10 seconds.</p>
              </div>
            )}
            {state.outcome && (
              <Results state={state} mySide={mySide} themName={themName} dispatch={dispatch} onRematch={askRematch} />
            )}
            {online && !chatShown && (
              <div className="pitch-bubbles">
                <ChatBubbles messages={chat.lines} themName={themName} />
              </div>
            )}
          </div>
          <Status state={state} meta={meta} touch={touch} dispatch={dispatch} onAdult={setAdult} />
        </div>
      </div>

      {touch && (
        <TouchControls
          buttons={touchButtons(meta)}
          disabled={(chatOpen && !chatBeside) || askToRotate}
          onChange={(mask) => {
            touchMask.current = mask
            session.current?.setTouchInput(mask)
          }}
        />
      )}

      {online && !chatBeside && (
        <button type="button" className="match-chat-toggle" aria-expanded={chatOpen} onClick={() => setChatOpen(!chatOpen)}>
          Chat{unread > 0 && <b aria-label={`${unread} unread`}>{unread}</b>}
        </button>
      )}
      {chatShown && (
        <div className="match-chat" style={visible}>
          <ChatPanel
            messages={chat.lines}
            themName={themName}
            muted={chat.muted}
            onToggleMute={chat.toggleMute}
            onSend={chat.send}
            maxLength={LIMITS.chat}
            closedText={state.opponentGone ? `${themName} left.` : null}
            onClose={chatBeside ? undefined : () => setChatOpen(false)}
            inputRef={chatInput}
          />
        </div>
      )}

      {phase === 'ai' && state.inviteOpen && <InviteDialog state={state} dispatch={dispatch} onAdult={setAdult} />}
      {phase === 'ai' && state.problem && <ProblemDialog state={state} dispatch={dispatch} />}

      {askToRotate && (
        <div className="rotate">
          <svg viewBox="0 0 120 90" aria-hidden="true">
            <path d="M8 4h36v72H8z" fill="none" stroke="#fff" strokeWidth="6" />
            <path d="M52 48h62v36H52z" fill="none" stroke="#f4c20d" strokeWidth="6" />
          </svg>
          <h2>Turn your phone sideways</h2>
          <p>The pitch is wide. If your screen is locked upright you can still play, only smaller.</p>
          <div className="actions">
            <Button look="line" onClick={() => setUpright(true)}>
              Play upright
            </Button>
            <Link href="/">Leave</Link>
          </div>
        </div>
      )}
    </main>
  )
}
