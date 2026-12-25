import type { Dispatch } from 'react'
import { Button, CopyField, Dialog } from '@2p/ui'
import type { FlowEvent, FlowState } from './flow.ts'

/** Phones have their own sheet for sending things to people. On a computer copying is quicker. */
const canShare = 'share' in navigator && matchMedia('(pointer: coarse)').matches

interface Props {
  state: FlowState
  dispatch: Dispatch<FlowEvent>
}

export function InviteDialog({ state, dispatch, onAdult }: Props & { onAdult: (adult: boolean) => void }) {
  const close = () => dispatch({ type: 'show-invite', open: false })

  if (state.adult !== true) {
    return (
      <Dialog key="age" title="Are you 18 or older?" onClose={() => onAdult(false)}>
        <p>Online matches, with friends too, are for people aged 18 or older. Playing the AI is open to everyone.</p>
        <div className="actions">
          <Button onClick={() => onAdult(true)}>I'm 18 or older</Button>
          <Button look="line" onClick={() => onAdult(false)}>
            I'm not, play the AI
          </Button>
        </div>
      </Dialog>
    )
  }
  const link = `${location.origin}/i/${state.inviteCode}?game=${state.gameId}`
  return (
    <Dialog key="invite" title="Play a friend" onClose={close}>
      <p>Send this link to one friend. Keep this page open: the match starts when they join.</p>
      {state.inviteCode ? (
        <>
          {canShare && (
            <Button className="share" onClick={() => void navigator.share({ url: link }).catch(() => {})}>
              Share link
            </Button>
          )}
          <CopyField label="Invite link" value={link} />
        </>
      ) : (
        <p role="status">
          {state.link === 'offline' ? "Can't reach the server. Trying again." : 'Making a link'}
        </p>
      )}
      <div className="actions">
        <Button look="line" onClick={close}>
          Play the AI while you wait
        </Button>
      </div>
    </Dialog>
  )
}

export function ProblemDialog({ state, dispatch }: Props) {
  const retry = () => dispatch({ type: 'retry' })
  const anyone = () => dispatch({ type: 'find-anyone' })

  if (state.problem === 'not-found') {
    return (
      <Dialog title="This invite has ended" onClose={anyone}>
        <p>Links stop working after 30 minutes, once used, or when your friend closes the page. Ask them for a new one.</p>
        <div className="actions">
          <Button onClick={anyone}>Play anyone</Button>
          <Button look="line" onClick={retry}>
            Try the link again
          </Button>
        </div>
      </Dialog>
    )
  }
  const mine = state.intent.kind === 'create'
  return (
    <Dialog title="Couldn't connect to your friend" onClose={anyone}>
      <p>
        One of your networks blocks direct connections. This often happens on mobile data or office Wi-Fi. Switching
        network can help. {mine ? 'Your link still works, so your friend can open it again.' : ''}
      </p>
      <div className="actions">
        <Button onClick={retry}>{mine ? 'Keep waiting' : 'Try again'}</Button>
        <Button look="line" onClick={anyone}>
          Play anyone
        </Button>
      </div>
    </Dialog>
  )
}
