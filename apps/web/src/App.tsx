import { Component, lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Button, buttonClass } from '@2p/ui'
import { svgUrl } from './CharacterPicker.tsx'
import { findGame, games } from './games.ts'
import { InvitePage } from './InvitePage.tsx'
import { Landing } from './Landing.tsx'
import { Page, Panel } from './Page.tsx'
import { restoreScreen } from './phone.ts'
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
    if (route.page !== 'play' && route.page !== 'invite') restoreScreen()
  }, [url, title])

  if (route.page === 'home') return <Landing nickname={nickname} onNickname={changeNickname} />
  if (route.page === 'terms') return <Terms />
  if (route.page === 'invite') {
    // Only a hint, to show and load the right game. The server says which one it is on connecting.
    const invited = findGame(route.game ?? '') ?? games[0]!
    if (joined !== route.code) {
      return <InvitePage game={invited} nickname={nickname} onNickname={changeNickname} onJoin={() => setJoined(route.code)} />
    }
    return (
      <Loading key={url}>
        <MatchScreen gameId={invited.meta.id} start={{ kind: 'join', code: route.code }} nickname={nickname} />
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
    <Page>
      <Panel title="Page not found" picture={svgUrl(games[0]!.art)}>
        <p>The link may be old, or missing a piece.</p>
        <div className="actions">
          <Link className={buttonClass('solid')} href="/">
            Go to the games
          </Link>
        </div>
      </Panel>
    </Page>
  )
}

/** The match screen's own shape, so nothing jumps when it arrives. */
function LoadingMatch() {
  return (
    <main className="match" style={{ '--ratio': 2 } as CSSProperties}>
      <div className="match-top" />
      <div className="stage-area">
        <div className="stage">
          <div className="pitch">
            <p className="pitch-banner">Loading</p>
          </div>
          <div className="status" />
        </div>
      </div>
    </main>
  )
}

function Loading({ children }: { children: ReactNode }) {
  return (
    <LoadError>
      <Suspense fallback={<LoadingMatch />}>{children}</Suspense>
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
      <Page>
        <Panel title="The game didn't load" picture={svgUrl(games[0]!.art)}>
          <p>Check your connection, then reload the page.</p>
          <div className="actions">
            <Button onClick={() => location.reload()}>Reload</Button>
          </div>
        </Panel>
      </Page>
    )
  }
}
