import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

export type Route =
  | { page: 'home' }
  | { page: 'play'; game: string; friend: boolean }
  | { page: 'invite'; code: string; game: string | null }
  | { page: 'terms' }
  | { page: 'missing' }

export function matchRoute(url: string): Route {
  const { pathname, searchParams } = new URL('http://x' + url) // not a base, or a path starting with // is read as a host
  const [first, second, extra] = pathname.split('/').filter(Boolean)
  if (extra) return { page: 'missing' }
  if (!first) return { page: 'home' }
  if (first === 'terms' && !second) return { page: 'terms' }
  if (first === 'play' && second) return { page: 'play', game: second, friend: searchParams.has('friend') }
  if (first === 'i' && second && /^[\w-]{1,64}$/.test(second)) return { page: 'invite', code: second, game: searchParams.get('game') }
  return { page: 'missing' }
}

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener('popstate', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('popstate', fn)
  }
}

export function navigate(to: string) {
  history.pushState(null, '', to)
  window.scrollTo(0, 0)
  notify()
}

export const useUrl = () => useSyncExternalStore(subscribe, () => location.pathname + location.search)

export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  function click(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(href)
  }
  return <a href={href} onClick={click} {...rest} />
}
