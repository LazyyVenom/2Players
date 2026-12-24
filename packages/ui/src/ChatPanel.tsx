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
  /** Only the quick messages and the message box. Switching keeps a half-typed message and the cursor. */
  compact?: boolean
  /** Messages that can be sent with one press. */
  quick?: readonly string[]
  /** After a message is sent. */
  onSent?: () => void
  /** Escape in the message box. */
  onEscape?: () => void
  inputRef?: RefObject<HTMLInputElement | null>
}

export function ChatPanel(props: ChatPanelProps) {
  const { messages, themName, muted, onToggleMute, onSend, maxLength, closedText, compact, quick, onSent, onEscape, inputRef } = props
  const [draft, setDraft] = useState('')
  const [failed, setFailed] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight)
  }, [messages.length, compact])

  function submit(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    const sent = onSend(text)
    setFailed(!sent)
    if (!sent) return
    setDraft('')
    onSent?.()
  }

  const mute = (
    <Button look="text" className="ui-chat-mute" aria-pressed={muted} onClick={onToggleMute}>
      {muted ? 'Unmute' : 'Mute'}
    </Button>
  )

  return (
    <section className="ui-chat" aria-label={`Chat with ${themName}`}>
      {!compact && (
        <header>
          <h2>{themName}</h2>
          {mute}
        </header>
      )}
      {!compact && <div className="ui-chat-list" ref={list} role="log" aria-live="polite" tabIndex={0} aria-label="Messages">
        {messages.length === 0 && !muted && <p className="ui-chat-note">No messages yet.</p>}
        {messages.map((m) => (
          <p key={m.id} className={`ui-chat-line ui-chat-${m.from}`} dir="auto">
            <span className="ui-sr">{m.from === 'me' ? 'You' : themName}: </span>
            {m.text}
          </p>
        ))}
        {muted && <p className="ui-chat-note">{themName} is muted. New messages from them are hidden.</p>}
      </div>}
      {quick && !closedText && (
        <div className="ui-chat-quick">
          {quick.map((text, i) => (
            <button
              key={text}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur()
                const sent = onSend(text)
                setFailed(!sent)
                if (sent) onSent?.()
              }}
            >
              {text} <kbd aria-hidden="true">{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
      {closedText ? (
        <p className="ui-chat-note ui-chat-closed">{closedText}</p>
      ) : (
        <form onSubmit={submit}>
          <input
            ref={inputRef}
            aria-label="Message"
            placeholder={`Message ${themName}`}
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
                onEscape?.()
              }
            }}
          />
          <span className="ui-chat-hint" aria-hidden="true">
            <kbd className="when-idle">Enter</kbd>
            <span className="when-typing">
              <kbd>Esc</kbd> {compact ? 'back to game' : 'done'}
            </span>
          </span>
          <Button type="submit">Send</Button>
          {failed && <p role="alert">Not sent. Wait a moment and try again.</p>}
        </form>
      )}
      {compact && mute}
    </section>
  )
}
