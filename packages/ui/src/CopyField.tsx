import { useEffect, useId, useRef, useState } from 'react'
import { Button } from './Button.tsx'

export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')

  useEffect(() => {
    if (state !== 'copied') return
    const timer = setTimeout(() => setState('idle'), 2500)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setState('copied')
    } catch {
      // Clipboard access is refused on plain http and by some browsers.
      input.current?.select()
      setState('manual')
    }
  }

  return (
    <div className="ui-field ui-copy">
      <label htmlFor={id}>{label}</label>
      <div>
        <input ref={input} id={id} value={value} readOnly onFocus={(e) => e.currentTarget.select()} />
        <Button onClick={copy}>{state === 'copied' ? 'Copied' : 'Copy'}</Button>
      </div>
      <p role="status">{state === 'manual' ? 'Copying was blocked. The link is selected, copy it by hand.' : ''}</p>
    </div>
  )
}
