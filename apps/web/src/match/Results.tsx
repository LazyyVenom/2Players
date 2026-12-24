import { useEffect, useRef, type Dispatch } from 'react'
import type { Side } from '@2p/engine'
import { Button, buttonClass } from '@2p/ui'
import { Link } from '../router.tsx'
import type { FlowEvent, FlowState } from './flow.ts'

interface Props {
  state: FlowState
  mySide: Side
  themName: string
  /** Of the winner, or of the player after a draw. */
  picture?: string
  dispatch: Dispatch<FlowEvent>
  onRematch: () => void
}

export function Results({ state, mySide, themName, picture, dispatch, onRematch }: Props) {
  const { winner, score } = state.outcome!
  const title = winner === null ? 'Draw' : winner === mySide ? 'You won' : `${themName} won`
  const online = state.match !== null

  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // Someone in the middle of a chat message keeps their place.
    if (!(document.activeElement instanceof HTMLInputElement)) heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <section className="results" aria-labelledby="result">
      <div className="results-picture">{picture && <img src={picture} alt="" />}</div>
      <div className="results-text">
        <h2 id="result" tabIndex={-1} ref={heading}>
          {title} <span className="results-score">{score.join('-')}</span>
        </h2>
        {online && (
          <p role="status">
            {state.opponentGone
              ? `${themName} left.`
              : state.rematch === 'offered'
                ? `${themName} wants a rematch.`
                : state.rematch === 'asked'
                  ? `Waiting for ${themName} to accept.`
                  : ''}
          </p>
        )}
        <div className="actions">
          {online ? (
            <>
              {!state.opponentGone && (
                <Button disabled={state.rematch === 'asked'} onClick={onRematch}>
                  Rematch <kbd aria-hidden="true">R</kbd>
                </Button>
              )}
              <Button look={state.opponentGone ? 'solid' : 'line'} onClick={() => dispatch({ type: 'find-anyone' })}>
                Find another <kbd aria-hidden="true">N</kbd>
              </Button>
            </>
          ) : (
            <>
              <Button onClick={() => dispatch({ type: 'play-ai-again' })}>
                Play the AI again <kbd aria-hidden="true">Enter</kbd>
              </Button>
              <Link className={buttonClass('line')} href="/">
                Home
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
