import type { Dispatch } from 'react'
import { Button } from '@2p/ui'
import type { FlowEvent, FlowState } from './flow.ts'
import { useMedia } from './useMedia.ts'

interface Props {
  state: FlowState
  touch: boolean
  /** The table stands on its end on a phone, so there is one short line for this. */
  narrow: boolean
  onKeys: () => void
  dispatch: Dispatch<FlowEvent>
  onAdult: (adult: boolean) => void
}

/**
 * What is happening online, and what the player can do about it. A line under the pitch, or on a
 * phone held sideways a few words in the corner.
 */
export function Status({ state, touch, narrow, onKeys, dispatch, onAdult }: Props) {
  const low = useMedia('(orientation: landscape) and (max-height: 500px)')
  const brief = narrow || (low && touch)
  const keys = !touch && (
    <Button look="text" className="status-keys" onClick={onKeys}>
      Keys <kbd aria-hidden="true">?</kbd>
    </Button>
  )

  if (state.adult === null && state.intent.kind === 'public') {
    return (
      <div className="status status-ask">
        <p>{brief ? 'Online? 18 or older?' : 'Play online? Are you 18 or older?'}</p>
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
        {!brief && <p role="status">You're playing the AI only.</p>}
        <Button look="text" onClick={() => dispatch({ type: 'ask-age' })}>
          Play online
        </Button>
        {keys}
      </div>
    )
  }

  const busy = state.link !== 'offline' && typeof state.link === 'string'
  return (
    <div className="status">
      {busy && <span className="searching" aria-hidden="true" />}
      <p role="status">{brief ? describeBriefly(state) : describe(state)}</p>
      <Action state={state} dispatch={dispatch} brief={brief} />
      {keys}
    </div>
  )
}

export function describe({ link, notice, intent }: FlowState): string {
  if (link === 'offline') return "Can't reach the server. You can keep playing the AI."
  if (typeof link === 'object') {
    if (link.refused === 'outdated') return 'There is a new version of the site.'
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

function describeBriefly({ link, notice, intent }: FlowState): string {
  if (link === 'offline') return 'Offline'
  if (typeof link === 'object') return link.refused === 'outdated' ? 'New version' : 'Server busy'
  if (intent.kind === 'create') return 'Waiting'
  if (intent.kind === 'join') return 'Connecting'
  return notice?.kind === 'left' ? 'They left. Searching' : 'Searching'
}

function Action({ state, dispatch, brief }: Pick<Props, 'state' | 'dispatch'> & { brief: boolean }) {
  if (state.intent.kind === 'create') {
    return (
      <>
        <Button look="text" onClick={() => dispatch({ type: 'show-invite', open: true })}>
          Show link
        </Button>
        {!brief && (
          <Button look="text" onClick={() => dispatch({ type: 'find-anyone' })}>
            Play anyone
          </Button>
        )}
      </>
    )
  }
  if (typeof state.link === 'object' && state.link.refused === 'outdated') {
    return (
      <Button look="text" onClick={() => location.reload()}>
        Reload
      </Button>
    )
  }
  if (state.intent.kind === 'join' || brief) return null
  return (
    <Button look="text" onClick={() => dispatch({ type: 'play-friend' })}>
      Play a friend
    </Button>
  )
}
