import { useEffect, useRef, type RefObject } from 'react'
import type { ChatLine, MatchSession, Side } from '@2p/engine'

/** Long messages stay a little longer. */
const showFor = (text: string) => 2600 + text.length * 45

/** The latest message from each player, following their character around the pitch. */
export function HeadBubbles({ lines, playing, mySide, session }: {
  lines: ChatLine[]
  /** Messages sent during the countdown wait until this is true. */
  playing: boolean
  mySide: Side
  session: RefObject<MatchSession | null>
}) {
  const first = useRef(lines.at(-1)?.id ?? 0)
  const latest = (from: ChatLine['from']) => lines.findLast((l) => l.from === from && l.id > first.current)
  if (!playing) return null
  return (
    <>
      <Bubble key={`me${latest('me')?.id}`} line={latest('me')} side={mySide} session={session} />
      <div role="status">
        <Bubble key={`them${latest('them')?.id}`} line={latest('them')} side={mySide === 0 ? 1 : 0} session={session} />
      </div>
    </>
  )
}

function Bubble({ line, side, session }: { line?: ChatLine; side: Side; session: RefObject<MatchSession | null> }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!line || !el) return
    const until = performance.now() + showFor(line.text)
    let frame = 0
    const follow = (now: number) => {
      const at = session.current?.heads()?.[side]
      const box = el.offsetParent
      el.style.visibility = at && now < until ? 'visible' : 'hidden'
      if (now >= until) return
      frame = requestAnimationFrame(follow)
      if (!at || !box) return
      const half = el.offsetWidth / 2 + 6
      const x = at.x * box.clientWidth
      const inside = Math.min(box.clientWidth - half, Math.max(half, x))
      const y = Math.max(el.offsetHeight + 6, at.y * box.clientHeight)
      el.style.transform = `translate(${inside}px, ${y}px) translate(-50%, -100%)`
      el.style.setProperty('--tail', `${Math.max(-half + 20, Math.min(half - 20, x - inside))}px`)
    }
    frame = requestAnimationFrame(follow)
    return () => cancelAnimationFrame(frame)
  }, [])
  if (!line) return null
  return (
    <p className="bubble" ref={ref} dir="auto">
      <span>{line.text}</span>
    </p>
  )
}
