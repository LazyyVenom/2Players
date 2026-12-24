import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { Button } from './Button.tsx'

export interface ChatMessage {
  id: number
  from: 'me' | 'them'
  text: string
}

export interface ChatPanelProps {
  messages: ChatMessage[]
  themName: string
  muted: boolean
  onToggleMute: () => void
  /** Returns false when the message was not sent. */
  onSend: (text: string) => boolean
  maxLength: number
  /** Set when the other person can no longer receive messages. */
  closedText?: string | null
  /** Shows a close button, for use as an overlay. */
  onClose?: () => void
  inputRef?: RefObject<HTMLInputElement | null>
}

export function ChatPanel(props: ChatPanelProps) {
  const { messages, themName, muted, onToggleMute, onSend, maxLength, closedText, onClose, inputRef } = props
  const [draft, setDraft] = useState('')
  const [failed, setFailed] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight)
  }, [messages.length])

  function submit(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    const sent = onSend(text)
    setFailed(!sent)
    if (sent) setDraft('')
  }

  return (
    <section className="ui-chat" aria-label={`Chat with ${themName}`}>
      <header>
        <h2>{themName}</h2>
        <Button look="text" aria-pressed={muted} onClick={onToggleMute}>
          {muted ? 'Unmute' : 'Mute'}
        </Button>
        {onClose && (
          <Button look="text" onClick={onClose}>
            Close
          </Button>
        )}
      </header>
      <div className="ui-chat-list" ref={list} role="log" aria-live="polite" tabIndex={0} aria-label="Messages">
        {messages.length === 0 && !muted && <p className="ui-chat-note">No messages yet.</p>}
        {messages.map((m) => (
          <p key={m.id} className={`ui-chat-line ui-chat-${m.from}`} dir="auto">
            <b>{m.from === 'me' ? 'You' : themName}</b> {m.text}
          </p>
        ))}
        {muted && <p className="ui-chat-note">{themName} is muted. New messages from them are hidden.</p>}
      </div>
      {closedText ? (
        <p className="ui-chat-note ui-chat-closed">{closedText}</p>
      ) : (
        <form onSubmit={submit}>
          <input
            ref={inputRef}
            aria-label="Message"
            placeholder="Message"
            value={draft}
            maxLength={maxLength}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Letters typed here must not reach page-level game keys.
              e.stopPropagation()
              if (e.key === 'Escape') {
                e.currentTarget.blur()
                onClose?.()
              }
            }}
          />
          <Button type="submit">Send</Button>
          {failed && <p role="alert">Not sent. Wait a moment and try again.</p>}
        </form>
      )}
    </section>
  )
}
