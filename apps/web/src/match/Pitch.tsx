import { useEffect, useRef } from 'react'
import type { GameModule, MatchSession, MatchView } from '@2p/engine'

interface Props {
  game: GameModule<any, any>
  create: (canvas: HTMLCanvasElement) => MatchSession
  /** Once true the match starts. Sessions cannot be paused from here afterwards. */
  running: boolean
  onSession: (session: MatchSession | null) => void
  onView: (view: MatchView) => void
}

/** One match session on one canvas. Give it a new key for a new match. */
export function Pitch({ game, create, running, onSession, onView }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const session = useRef<MatchSession | null>(null)
  const latest = useRef({ create, onSession, onView })
  latest.current = { create, onSession, onView }

  useEffect(() => {
    const s = latest.current.create(canvas.current!)
    session.current = s
    latest.current.onSession(s)
    const off = s.subscribe((view) => latest.current.onView(view))
    return () => {
      off()
      s.destroy()
      session.current = null
      latest.current.onSession(null)
    }
  }, [])

  useEffect(() => {
    if (running) session.current?.start()
  }, [running])

  return <canvas ref={canvas} role="img" aria-label={`${game.meta.name} match`} />
}
