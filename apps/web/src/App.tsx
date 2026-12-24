import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Button } from '@2p/ui'
import { findGame, games } from './games.ts'
import { InvitePage } from './InvitePage.tsx'
import { Landing } from './Landing.tsx'
import { Link, matchRoute, useUrl } from './router.tsx'
import { loadNickname, saveNickname } from './storage.ts'
import { Terms } from './Terms.tsx'

const MatchScreen = lazy(() => import('./match/MatchScreen.tsx'))

export function App() {
  const url = useUrl()
  const route = matchRoute(url)
  const [nickname, setNickname] = useState(loadNickname)
  const [joined, setJoined] = useState<string | null>(null)
  const game = route.page === 'play' ? findGame(route.game) : undefined

  function changeNickname(name: string) {
    setNickname(name)
    saveNickname(name)
  }

  const title = game?.meta.name ?? { home: null, play: null, invite: 'Invite', terms: 'Terms', missing: 'Not found' }[route.page]
  useEffect(() => {
    document.title = title ? `${title} - 2Players` : '2Players'
    // Leaving an invite and opening it again should ask again.
    setJoined(null)
  }, [url, title])

  if (route.page === 'home') return <Landing nickname={nickname} onNickname={changeNickname} />
  if (route.page === 'terms') return <Terms />
  if (route.page === 'invite') {
    if (joined !== route.code) {
      return <InvitePage nickname={nickname} onNickname={changeNickname} onJoin={() => setJoined(route.code)} />
    }
    // Which game it is only becomes known on connecting, so warm up with the first one.
    return (
      <Loading key={url}>
        <MatchScreen gameId={games[0]!.meta.id} start={{ kind: 'join', code: route.code }} nickname={nickname} />
      </Loading>
    )
  }
  if (game && route.page === 'play') {
    return (
      <Loading key={url}>
        <MatchScreen gameId={game.meta.id} start={{ kind: route.friend ? 'create' : 'public' }} nickname={nickname} />
      </Loading>
    )
  }
  return (
    <main className="plain">
      <h1>Page not found</h1>
      <p>
        <Link href="/">Go to the games</Link>
      </p>
    </main>
  )
}

function Loading({ children }: { children: ReactNode }) {
  return (
    <LoadError>
      <Suspense fallback={<p className="loading">Loading</p>}>{children}</Suspense>
    </LoadError>
  )
}

class LoadError extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="plain">
        <h1>The game didn't load</h1>
        <p>Check your connection, then reload the page.</p>
        <Button onClick={() => location.reload()}>Reload</Button>
      </main>
    )
  }
}
