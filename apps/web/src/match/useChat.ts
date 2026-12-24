import { useEffect, useRef, useState } from 'react'
import type { ChatLine, Peer } from '@2p/engine'

export function useChat(peer: Peer | null) {
  const [lines, setLines] = useState<ChatLine[]>([])
  const [muted, setMuted] = useState(false)
  const mutedNow = useRef(muted)
  mutedNow.current = muted

  useEffect(() => {
    setLines([])
    setMuted(false)
    return peer?.onChat((line) => {
      if (line.from === 'them' && mutedNow.current) return
      setLines((old) => [...old, line].slice(-200))
    })
  }, [peer])

  return {
    lines,
    muted,
    toggleMute: () => setMuted((m) => !m),
    send: (text: string) => peer?.sendChat(text) ?? false,
  }
}
