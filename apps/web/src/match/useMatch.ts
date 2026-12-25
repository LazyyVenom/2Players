import { useEffect, useReducer, useRef } from 'react'
import { createMatchmaker, type Matchmaker } from '@2p/engine'
import { findGame } from '../games.ts'
import { loadAdult, saveAdult } from '../storage.ts'
import { iceServers, wsUrl } from './config.ts'
import { initFlow, onlineRequest, reduce, type Intent } from './flow.ts'
import { useChat } from './useChat.ts'
import { useVisible } from './useVisible.ts'

/** Connects the pure flow to the matchmaker and the current peer. */
export function useMatch(o: { gameId: string; start: Intent; nickname: string }) {
  const [state, dispatch] = useReducer(reduce, o, (o) =>
    initFlow({ gameId: o.gameId, intent: o.start, adult: loadAdult() }),
  )
  const latest = useRef(state)
  latest.current = state
  const matchmaker = useRef<Matchmaker | null>(null)
  const peer = state.match?.peer ?? null
  const chat = useChat(peer)

  useEffect(() => {
    const mm = createMatchmaker({ url: wsUrl(), iceServers: iceServers() })
    matchmaker.current = mm
    const off = mm.on((e) => {
      switch (e.type) {
        case 'found':
          if (onlineRequest(latest.current) && findGame(e.gameId)) dispatch(e)
          else e.peer.close()
          return
        case 'error':
          return dispatch({ type: 'refused', code: e.code })
        default:
          return dispatch(e)
      }
    })
    return () => {
      off()
      mm.destroy()
      matchmaker.current = null
    }
  }, [])

  const request = onlineRequest(state)
  // A hidden page cannot play, so it must not be paired: the other player would only wait for it.
  // An invite stays open, since its link is sent from another tab or app.
  const visible = useVisible()
  const kind = request?.kind === 'public' && !visible ? undefined : request?.kind
  const code = request?.kind === 'join' ? request.code : ''
  useEffect(() => {
    const mm = matchmaker.current
    if (!mm || latest.current.phase !== 'ai') return
    const { gameId } = latest.current
    if (kind === 'public') mm.search(gameId, o.nickname)
    else if (kind === 'create') mm.createInvite(gameId, o.nickname)
    else if (kind === 'join') mm.joinInvite(code, o.nickname)
    else mm.cancel()
  }, [kind, code, state.attempt, o.nickname])

  useEffect(() => {
    if (state.phase !== 'countdown') return
    const timer = setTimeout(() => dispatch({ type: 'tick' }), 1000)
    return () => clearTimeout(timer)
  }, [state.phase, state.count])

  useEffect(() => {
    if (!peer) return
    const gone = () => peer.status === 'closed' || peer.status === 'failed'
    const offs = [
      peer.onStatus(() => {
        if (gone()) dispatch({ type: 'opponent-left' })
      }),
      peer.onRematch((r) => dispatch({ type: r === 'agreed' ? 'rematch-agreed' : 'rematch-offered' })),
    ]
    if (gone()) dispatch({ type: 'opponent-left' })
    return () => {
      offs.forEach((off) => off())
      peer.close()
    }
  }, [peer])

  return {
    state,
    dispatch,
    chat,
    setAdult(adult: boolean) {
      saveAdult(adult)
      dispatch({ type: 'adult', adult })
    },
    askRematch() {
      dispatch({ type: 'ask-rematch' })
      peer?.offerRematch()
    },
  }
}
