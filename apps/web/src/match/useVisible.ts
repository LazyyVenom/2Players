import { useSyncExternalStore } from 'react'

/** False while the page is in another tab, behind another window or on a locked phone. */
export function useVisible() {
  return useSyncExternalStore(
    (fn) => {
      document.addEventListener('visibilitychange', fn)
      return () => document.removeEventListener('visibilitychange', fn)
    },
    () => !document.hidden,
  )
}
