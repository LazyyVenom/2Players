import type { Dispatch } from 'react'
import type { GameMeta } from '@2p/engine'
import { Button } from '@2p/ui'
import type { FlowEvent, FlowState } from './flow.ts'

interface Props {
  state: FlowState
  meta: GameMeta
  touch: boolean
  dispatch: Dispatch<FlowEvent>
  onAdult: (adult: boolean) => void
}

/** The line under the pitch: what is happening online, and what the player can do about it. */
export function Status({ state, meta, touch, dispatch, onAdult }: Props) {
  if (state.match) return <div className="status">{!touch && <Keys meta={meta} />}</div>

  if (state.adult === null && state.intent.kind === 'public') {
    return (
      <div className="status status-ask">
        <p>Play online? Are you 18 or older?</p>
        <div>
          <Button onClick={() => onAdult(true)}>Yes</Button>
          <Button look="line" onClick={() => onAdult(false)}>
            No
          </Button>
        </div>
      </div>
    )
  }
  if (state.adult !== true) {
    return (
      <div className="status">
        <p role="status">You're playing the AI only.</p>
        <Button look="text" onClick={() => dispatch({ type: 'ask-age' })}>
          Play online
        </Button>
        {!touch && <Keys meta={meta} />}
      </div>
    )
  }

  const busy = state.link !== 'offline' && typeof state.link === 'string'
  return (
    <div className="status">
      {busy && <span className="searching" aria-hidden="true" />}
      <p role="status">{describe(state)}</p>
      <Action state={state} dispatch={dispatch} />
      {!touch && <Keys meta={meta} />}
    </div>
  )
}

export function describe({ link, notice, intent }: FlowState): string {
  if (link === 'offline') return "Can't reach the server. You can keep playing the AI."
  if (typeof link === 'object') {
    return link.refused === 'server_full' || link.refused === 'rate_limited'
      ? 'The server is busy. It will be tried again.'
      : 'Online play is not available right now.'
  }
  if (intent.kind === 'create') return 'Waiting for your friend'
  if (intent.kind === 'join') return 'Connecting to your friend'
  if (notice?.kind === 'left') return `${notice.name} left. Searching for another player`
  if (notice?.kind === 'connect-failed') return "Couldn't connect to that player. Still searching"
  return 'Searching for a player'
}

function Action({ state, dispatch }: Pick<Props, 'state' | 'dispatch'>) {
  if (state.intent.kind === 'create') {
    return (
      <>
        <Button look="text" onClick={() => dispatch({ type: 'show-invite', open: true })}>
          Show link
        </Button>
        <Button look="text" onClick={() => dispatch({ type: 'find-anyone' })}>
          Play anyone
        </Button>
      </>
    )
  }
  if (state.intent.kind === 'join') return null
  return (
    <Button look="text" onClick={() => dispatch({ type: 'play-friend' })}>
      Play a friend
    </Button>
  )
}

const KEY_NAMES: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
const keyName = (code: string) => KEY_NAMES[code] ?? code.replace(/^Key/, '')

function Keys({ meta }: { meta: GameMeta }) {
  return (
    <dl className="keys">
      {meta.controls.map((c) => (
        <div key={c.button}>
          <dt>{c.label}</dt>
          <dd>
            {c.keys.map((k) => (
              <kbd key={k}>{keyName(k)}</kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}
