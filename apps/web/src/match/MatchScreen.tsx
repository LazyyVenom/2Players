import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import {
  Button as Bit,
  createAiSession,
  createOnlineSession,
  speaker,
  type GameMeta,
  type GameModule,
  type MatchSession,
  type MatchView,
} from '@2p/engine'
import { LIMITS } from '@2p/protocol'
import { Button, ChatPanel, Scoreboard, TouchControls, type TouchButton } from '@2p/ui'
import { svgUrl, usePortraits } from '../CharacterPicker.tsx'
import { findGame, type GameEntry } from '../games.ts'
import { buzz } from '../phone.ts'
import { Link, navigate } from '../router.tsx'
import { loadCharacter, loadMuted, saveMuted } from '../storage.ts'
import { Board } from './Board.tsx'
import { InviteDialog, ProblemDialog } from './dialogs.tsx'
import type { Intent } from './flow.ts'
import { HeadBubbles } from './HeadBubbles.tsx'
import { KeysDialog, keyName } from './KeysDialog.tsx'
import { Pitch } from './Pitch.tsx'
import { Results } from './Results.tsx'
import { Status } from './Status.tsx'
import { useKeys } from './useKeys.ts'
import { useMatch } from './useMatch.ts'
import { useMedia } from './useMedia.ts'

const QUICK = ['Nice one', 'Lucky', 'Oops', 'Again?'] as const
const TWICE_MS = 2000

const ICONS: Record<number, TouchButton['icon']> = { [Bit.Left]: 'left', [Bit.Right]: 'right', [Bit.Jump]: 'up', [Bit.Action]: 'hand' }

const touchButtons = (meta: GameMeta): TouchButton[] =>
  meta.controls.map((c) => ({ value: c.button, label: c.label, zone: c.zone, icon: c.icon ?? ICONS[c.button] }))

/** How to play, during the first countdown. Phones show it on the buttons, where a game has them. */
function Hint({ meta, touch }: { meta: GameMeta; touch: boolean }) {
  if (meta.drag) {
    return <p className="pitch-note pitch-keys">{touch ? 'Drag anywhere to move' : 'Move with the mouse or the arrow keys'}</p>
  }
  return (
    <p className="pitch-note pitch-keys">
      {meta.controls.map((c) => (
        <span key={c.button}>
          <kbd>{keyName(c.keys[0]!)}</kbd> {c.label.toLowerCase()}
        </span>
      ))}
    </p>
  )
}

export default function MatchScreen(props: { gameId: string; start: Intent; nickname: string }) {
  const { state, dispatch, chat, setAdult, askRematch } = useMatch(props)
  const entry = findGame(state.gameId)!
  const { meta } = entry
  const { phase, match } = state
  const online = match !== null
  const [character] = useState(() => loadCharacter(meta))
  const portraits = usePortraits(entry)

  const [loaded, setLoaded] = useState<{ entry: GameEntry; game: GameModule<any, any> } | null>(null)
  // Joining a friend can change the game, and a match must never start with the one before.
  const game = loaded?.entry === entry ? loaded.game : null
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => {
    let current = true
    entry.load().then(
      (game) => current && setLoaded({ entry, game }),
      () => current && setLoadFailed(true),
    )
    return () => {
      current = false
    }
  }, [entry])
  if (loadFailed) throw new Error('The game did not load')

  const session = useRef<MatchSession | null>(null)
  const touchMask = useRef(0)
  const screen = useRef<HTMLElement>(null)
  const [view, setView] = useState<MatchView | null>(null)
  const { matchNo } = state
  const matchSeed = useMemo(() => match?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!, [matchNo])
  // Reported straight from the session, so a new match can never inherit the last one's result.
  const touch = useMedia('(any-pointer: coarse)')
  const goals = useRef(0)
  function onView(next: MatchView) {
    setView(next)
    const total = next.hud.score[0] + next.hud.score[1]
    if (touch && total > goals.current) buzz(60)
    goals.current = total
    if (next.result) {
      dispatch({ type: 'finished', matchNo, outcome: { winner: next.result.winner, score: next.hud.score, summary: next.hud.summary } })
    }
  }

  const { drag } = meta
  /** On an upright screen a game played by dragging stands on its end, with your side at the bottom. */
  const tall = useMedia('(orientation: portrait)') && drag !== undefined
  const portraitPhone = useMedia('(orientation: portrait) and (max-width: 600px) and (pointer: coarse)')

  // The first AI match waits for the invite dialog, since the player opened that and not the match.
  const running = phase === 'online' || (phase === 'ai' && !(state.inviteOpen && matchNo === 1))

  const over = state.outcome !== null
  const peer = match?.peer
  const [theirCharacter, setTheirCharacter] = useState<number | null>(null)
  useEffect(() => {
    setTheirCharacter(null)
    if (!peer || !meta.characters) return
    peer.sendCharacter(character)
    return peer.onCharacter(setTheirCharacter)
  }, [peer])

  // On touch screens the message box stays away until asked for. After the match, chat is always there.
  const [chatOpen, setChatOpen] = useState(false)
  const chatShown = online && (over || chatOpen || !touch)
  const chatInput = useRef<HTMLInputElement>(null)
  const [readUpTo, setReadUpTo] = useState(0)
  const lastId = chat.lines.at(-1)?.id ?? 0
  useEffect(() => {
    if (!online) {
      setChatOpen(false)
      setReadUpTo(0)
    } else if (chatShown) setReadUpTo(lastId)
  }, [online, chatShown, lastId])
  useEffect(() => setChatOpen(false), [matchNo])
  const unread = chat.lines.filter((l) => l.from === 'them' && l.id > readUpTo).length
  function openChat() {
    flushSync(() => setChatOpen(true))
    chatInput.current?.focus()
  }

  const [keysOpen, setKeysOpen] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const pressed = useRef({ what: '', at: 0 })
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), TWICE_MS)
    return () => clearTimeout(timer)
  }, [note])
  /** For keys that end a match, where one slip should not be enough. */
  function twice(what: string, act: () => void) {
    const now = performance.now()
    if (pressed.current.what === what && now - pressed.current.at < TWICE_MS) {
      pressed.current.what = ''
      setNote(null)
      return act()
    }
    pressed.current = { what, at: now }
    setNote(what)
  }

  const [muted, setMuted] = useState(loadMuted)
  useEffect(() => {
    speaker.muted = muted
    saveMuted(muted)
  }, [muted])
  useEffect(() => speaker.attach(), [])

  const paused = view?.paused === 'self'
  const findAnother = () => dispatch({ type: 'find-anyone' })
  const playAgain = () => dispatch({ type: 'play-ai-again' })
  const rematch = over && !state.opponentGone && state.rematch !== 'asked' ? askRematch : undefined
  const quick = QUICK.map((text, i) => [i + 1, () => void (chat.send(text) || setNote('Not sent. Wait a moment'))])
  useKeys({
    '?': () => setKeysOpen(true),
    m: () => setMuted(!muted),
    f: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {}),
    escape: () => twice('Press Esc again to leave', () => navigate('/')),
    ...(online
      ? {
          enter: state.opponentGone ? undefined : openChat,
          n: phase === 'online' ? () => twice('Press N again to skip this player', findAnother) : findAnother,
          r: rematch,
          ...(state.opponentGone ? {} : Object.fromEntries(quick)),
        }
      : {
          enter: over ? playAgain : () => session.current?.skip(),
          p: running && !over ? () => session.current?.togglePause() : undefined,
          r: playAgain,
        }),
  })

  // Online matches have already had their 3-2-1, so the game's own is not shown on top of it.
  const called = view?.hud.banner ?? null
  const banner = !running || over ? null : online && /^\d$/.test(called ?? '') ? 'Ready' : called

  const mySide = match?.side ?? 0
  const themName = match?.opponent ?? 'AI'
  const names = mySide === 0 ? ['You', themName] : [themName, 'You']
  const score = view?.hud.score ?? [0, 0]
  const shown = view?.hud.labels ?? score
  // In play the game knows who is who. Before that only the players themselves do.
  const mine = mySide === 0 ? [character, theirCharacter] : [theirCharacter, character]
  const cast = phase === 'countdown' ? mine : (view?.hud.characters ?? mine)
  const picture = (index: number | null | undefined) => {
    const svg = index == null ? undefined : portraits[index]
    return svg && svgUrl(svg)
  }

  return (
    <main
      ref={screen}
      className="match"
      data-drag={drag ? true : undefined}
      data-tall={tall || undefined}
      data-dark={meta.dark}
      data-online={online || undefined}
      data-touch={touch || undefined}
      data-over={over || undefined}
      style={{ '--ratio': tall ? meta.height / meta.width : meta.width / meta.height } as CSSProperties}
    >
      <h1 className="ui-sr">
        {meta.name}, you against {online ? themName : 'the AI'}
      </h1>
      <header className="match-top">
        <Link className="match-leave" href="/">
          Leave
        </Link>
        <Scoreboard
          left={{ name: names[0]!, score: shown[0]!, picture: picture(cast[0]) }}
          right={{ name: names[1]!, score: shown[1]!, picture: picture(cast[1]) }}
          secondsLeft={view?.hud.secondsLeft ?? 60}
        />
        <div className="match-tools">
          <button type="button" className="match-sound" aria-label="Sound" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor" />
              <path d={muted ? 'M16 9l6 6M22 9l-6 6' : 'M16 8.5q3 3.5 0 7M19 5.5q6 6.5 0 13'} fill="none" stroke="currentColor" strokeWidth="2.4" />
            </svg>
          </button>
          {online && touch && !over && (
            <button
              type="button"
              className="match-chat-toggle"
              aria-expanded={chatOpen}
              onClick={() => (chatOpen ? setChatOpen(false) : openChat())}
            >
              Chat{unread > 0 && <b aria-label={`${unread} unread`}>{unread}</b>}
            </button>
          )}
          {!online && touch && running && !over && !paused && (
            <button type="button" className="match-chat-toggle" onClick={() => session.current?.togglePause()}>
              Pause
            </button>
          )}
        </div>
      </header>

      <div className="stage-area">
        <div className="stage">
          <div className="pitch">
            {game && (
              // Keys here must differ between neighbours, or an old match can be left running unseen.
              <Pitch
                key={`pitch ${matchNo}`}
                game={game}
                running={running}
                create={(canvas) =>
                  match
                    ? createOnlineSession({ game, canvas, surface: screen.current!, peer: match.peer, side: match.side, seed: matchSeed, character })
                    : createAiSession({ game, canvas, surface: screen.current!, seed: matchSeed, character })
                }
                onSession={(s) => {
                  session.current = s
                  // A thumb held down through the countdown counts from the first moment.
                  s?.setTouchInput(touchMask.current)
                }}
                onView={onView}
              />
            )}
            {banner && !paused && <p key={`banner ${banner}`} className="pitch-banner">{banner}</p>}
            {banner && !paused && !online && (
              <Button className="pitch-skip" onClick={() => session.current?.skip()}>
                Skip <kbd aria-hidden="true">Enter</kbd>
              </Button>
            )}
            {banner && !paused && !online && (drag || !touch) && matchNo === 1 && score[0] + score[1] === 0 && (
              <Hint meta={meta} touch={touch} />
            )}
            {phase === 'countdown' && (
              <div className="versus">
                {cast.map((c, i) => (
                  <div key={i} data-me={i === mySide || undefined}>
                    {picture(c) && <img src={picture(c)} alt="" />}
                    <b>{names[i]}</b>
                  </div>
                ))}
                <p className="ui-sr" role="status">
                  {state.rematch === 'agreed' ? 'Rematch against' : 'Opponent found:'} {themName}
                </p>
                <strong key={state.count}>{state.count}</strong>
                <Button onClick={findAnother}>
                  Skip player <kbd aria-hidden="true">N</kbd>
                </Button>
              </div>
            )}
            {paused && !over && (
              <Board picture={picture(cast[mySide])}>
                <h2>Paused</h2>
                <div className="actions">
                  <Button onClick={() => session.current?.togglePause()}>
                    Carry on <kbd aria-hidden="true">P</kbd>
                  </Button>
                  <Button look="line" onClick={playAgain}>
                    Restart <kbd aria-hidden="true">R</kbd>
                  </Button>
                </div>
              </Board>
            )}
            {phase === 'online' && view?.paused === 'opponent-away' && (
              <Board picture={picture(cast[1 - mySide])}>
                <div role="status">
                  <h2>Waiting</h2>
                  <p>{themName} is away. The match ends after 10 seconds.</p>
                </div>
              </Board>
            )}
            {online && !over && (
              <HeadBubbles
                key={`bubbles ${matchNo}`}
                lines={chat.lines}
                playing={phase === 'online'}
                mySide={mySide}
                session={session}
              />
            )}
            {state.outcome && (
              <Results
                state={state}
                mySide={mySide}
                themName={themName}
                picture={picture(cast[state.outcome.winner ?? mySide])}
                dispatch={dispatch}
                onRematch={askRematch}
              />
            )}
            {note && (
              <p className="pitch-note" role="status">
                {note}
              </p>
            )}
          </div>
          {!online && (
            <Status state={state} touch={touch} narrow={tall && portraitPhone} onKeys={() => setKeysOpen(true)} dispatch={dispatch} onAdult={setAdult} />
          )}
          {portraitPhone && !drag && !over && <p className="turn">Turn your phone for a bigger picture</p>}
        </div>
      </div>

      {touch && !drag && !over && !paused && (
        <TouchControls
          buttons={touchButtons(meta)}
          onChange={(mask) => {
            if (mask & ~touchMask.current) buzz(8)
            touchMask.current = mask
            session.current?.setTouchInput(mask)
          }}
        />
      )}

      {online && (
        <div className="match-chat" hidden={!chatShown}>
          <ChatPanel
            messages={chat.lines}
            themName={themName}
            muted={chat.muted}
            onToggleMute={chat.toggleMute}
            onSend={chat.send}
            maxLength={LIMITS.chat}
            closedText={over && state.opponentGone ? `${themName} left.` : null}
            compact={!over}
            quick={QUICK}
            onSent={() => {
              if (over) return
              chatInput.current?.blur()
              setChatOpen(false)
            }}
            onEscape={() => setChatOpen(false)}
            inputRef={chatInput}
          />
        </div>
      )}
      {keysOpen && <KeysDialog meta={meta} online={online} quick={QUICK} onClose={() => setKeysOpen(false)} />}

      {phase === 'ai' && state.inviteOpen && <InviteDialog state={state} dispatch={dispatch} onAdult={setAdult} />}
      {phase === 'ai' && state.problem && <ProblemDialog state={state} dispatch={dispatch} />}
    </main>
  )
}
