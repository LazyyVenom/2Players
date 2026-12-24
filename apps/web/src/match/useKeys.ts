import { useEffect, useRef } from 'react'

/** Page shortcuts, by KeyboardEvent.key in lower case. Silent while typing, in dialogs and on focused buttons. */
export function useKeys(keys: Record<string, (() => void) | undefined>) {
  const latest = useRef(keys)
  latest.current = keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('dialog[open]')) return
      const at = e.target instanceof Element ? e.target : null
      if (at?.closest('input, textarea, select') || (e.key === 'Enter' && at?.closest('a, button'))) return
      const act = latest.current[e.key.toLowerCase()]
      if (!act) return
      e.preventDefault()
      act()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
