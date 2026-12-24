import { useEffect, useRef, useState } from 'react'
import type { ChatMessage } from './ChatPanel.tsx'

/** Briefly shows incoming messages while the chat panel is closed. */
export function ChatBubbles({ messages, themName, ms = 5000 }: { messages: ChatMessage[]; themName: string; ms?: number }) {
  const lastSeen = useRef(messages.at(-1)?.id ?? -1)
  const [shown, setShown] = useState<ChatMessage[]>([])
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const fresh = messages.filter((m) => m.id > lastSeen.current)
    if (fresh.length === 0) return
    lastSeen.current = fresh.at(-1)!.id
    const incoming = fresh.filter((m) => m.from === 'them')
    if (incoming.length === 0) return
    setShown((old) => [...old, ...incoming].slice(-2))
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      setShown((old) => old.filter((m) => !incoming.includes(m)))
    }, ms)
    timers.current.add(timer)
  }, [messages, ms])

  useEffect(() => {
    const all = timers.current
    return () => all.forEach(clearTimeout)
  }, [])

  return (
    <div className="ui-bubbles" role="status">
      {shown.map((m) => (
        <p key={m.id} dir="auto">
          <b>{themName}</b> {m.text}
        </p>
      ))}
    </div>
  )
}
