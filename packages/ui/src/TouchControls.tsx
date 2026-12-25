import { useEffect, useMemo, useRef, useState } from 'react'
import { nearestBox, toMask } from './touch.ts'

export interface TouchButton {
  /** One bit of the mask passed to onChange. */
  value: number
  label: string
  zone: 'left' | 'right'
  icon?: keyof typeof ICONS
}

const ICONS = { left: 'M15 4 6 12l9 8z', right: 'M9 4l9 8-9 8z', up: 'M4 15l8-9 8 9z', down: 'M4 9l8 9 8-9z', bolt: 'M14 2 5 14h6l-1 8 9-12h-6z', hand: 'M6.6 12h11.6v3.5a5.6 5.6 0 0 1-5.6 5.5h-1.2c-2 0-3.3-.9-4.2-2.6L3.7 14' }

/**
 * Two groups of hold-down buttons for thumbs. Each finger is tracked on its own and can slide
 * to a neighbouring button in its group without lifting. While disabled, everything is released
 * and fingers already down stay ignored until they are lifted and put down again.
 */
export function TouchControls({
  buttons,
  onChange,
  disabled = false,
}: {
  buttons: TouchButton[]
  onChange: (mask: number) => void
  disabled?: boolean
}) {
  const held = useRef(new Map<string, number>())
  const lastMask = useRef(0)
  const [mask, setMask] = useState(0)
  const latest = useRef(onChange)
  latest.current = onChange

  const update = useMemo(
    () => () => {
      const next = toMask(held.current.values())
      if (next === lastMask.current) return
      lastMask.current = next
      setMask(next)
      latest.current(next)
    },
    [],
  )

  useEffect(() => {
    const release = () => {
      held.current.clear()
      update()
      setRound((n) => n + 1)
    }
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
    return () => {
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', release)
      held.current.clear()
      update()
    }
  }, [update])

  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!disabled) return
    held.current.clear()
    update()
    // New zones have no memory of the fingers that were down.
    setRound((n) => n + 1)
  }, [disabled, update])

  const zone = (name: 'left' | 'right') => (
    <Zone
      key={`${name}${round}`}
      name={name}
      disabled={disabled}
      buttons={buttons.filter((b) => b.zone === name)}
      mask={mask}
      onHold={(pointer, value) => {
        const key = `${name}:${pointer}`
        if (value === 0) held.current.delete(key)
        else held.current.set(key, value)
        update()
      }}
    />
  )
  return (
    <>
      {zone('left')}
      {zone('right')}
    </>
  )
}

interface ZoneProps {
  name: 'left' | 'right'
  disabled: boolean
  buttons: TouchButton[]
  mask: number
  onHold: (pointer: number, value: number) => void
}

function Zone({ name, disabled, buttons, mask, onHold }: ZoneProps) {
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef({ disabled, buttons, onHold })
  latest.current = { disabled, buttons, onHold }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const active = new Set<number>()

    const track = (e: PointerEvent) => {
      const boxes = [...el.children].map((c) => c.getBoundingClientRect())
      const index = nearestBox(e.clientX, e.clientY, boxes, 48)
      latest.current.onHold(e.pointerId, latest.current.buttons[index]?.value ?? 0)
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      if (latest.current.disabled) return
      el.setPointerCapture(e.pointerId)
      active.add(e.pointerId)
      track(e)
    }
    const move = (e: PointerEvent) => {
      if (active.has(e.pointerId)) track(e)
    }
    const up = (e: PointerEvent) => {
      if (active.delete(e.pointerId)) latest.current.onHold(e.pointerId, 0)
    }
    // iOS Safari still selects text and zooms on a double tap unless the touch itself is cancelled.
    const block = (e: Event) => { if (e.cancelable) e.preventDefault() }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('lostpointercapture', up)
    el.addEventListener('contextmenu', block)
    el.addEventListener('touchstart', block, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('lostpointercapture', up)
      el.removeEventListener('contextmenu', block)
      el.removeEventListener('touchstart', block)
    }
  }, [])

  return (
    <div ref={ref} className={`ui-touch ui-touch-${name}`} data-disabled={disabled || undefined} role="group" aria-label={`Touch controls, ${name} thumb`}>
      {buttons.map((b) => (
        <div key={b.value} className="ui-touch-button" data-held={(mask & b.value) !== 0 || undefined}>
          {b.icon ? (
            <svg viewBox="0 0 24 24" role="img" aria-label={b.label}>
              <path d={ICONS[b.icon]} fill="currentColor" stroke="currentColor" strokeWidth={b.icon === 'hand' ? 2.4 : 0} strokeLinecap="round" strokeLinejoin="round" />
              {b.icon === 'hand' && <path d="M7.8 12V6M11.1 11V3.6M14.3 11V4.2M17.2 12V7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />}
            </svg>
          ) : (
            <span>{b.label}</span>
          )}
        </div>
      ))}
    </div>
  )
}
