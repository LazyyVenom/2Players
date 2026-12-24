import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (fn) => {
      const list = matchMedia(query)
      list.addEventListener('change', fn)
      return () => list.removeEventListener('change', fn)
    },
    () => matchMedia(query).matches,
  )
}

/** iOS slides the on-screen keyboard over the page without resizing it, so follow the visible part. */
export function useVisibleHeight(active: boolean): CSSProperties | undefined {
  const [box, setBox] = useState<CSSProperties>()
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return setBox(undefined)
    const measure = () => setBox({ top: vv.offsetTop, height: vv.height })
    measure()
    vv.addEventListener('resize', measure)
    vv.addEventListener('scroll', measure)
    return () => {
      vv.removeEventListener('resize', measure)
      vv.removeEventListener('scroll', measure)
    }
  }, [active])
  return box
}
