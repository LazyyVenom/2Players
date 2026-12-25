import { useEffect, useState } from 'react'

const EVERY_MS = 30_000

/** How many people are in each game right now. A game with only a few is left out by the server. */
export function usePlayers(): Record<string, number> {
  const [players, setPlayers] = useState<Record<string, number>>({})
  useEffect(() => {
    let current = true
    const ask = async () => {
      if (document.hidden) return
      let next: unknown = null
      try {
        const res = await fetch('/players')
        if (res.ok) next = await res.json()
      } catch {} // An old number is worse than none.
      if (current) setPlayers(valid(next))
    }
    void ask()
    const timer = setInterval(ask, EVERY_MS)
    document.addEventListener('visibilitychange', ask)
    return () => {
      current = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [])
  return players
}

const valid = (o: unknown): Record<string, number> =>
  o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, n]) => Number.isInteger(n) && n > 0)) : {}
