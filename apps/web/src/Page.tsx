import type { ReactNode } from 'react'
import { Link } from './router.tsx'

/** The frame every page outside a match shares: header, content, small print. */
export function Page({ foot, children }: { foot?: ReactNode; children: ReactNode }) {
  return (
    <div className="page">
      <header className="page-head">
        <Link className="wordmark" href="/">
          2Players
        </Link>
      </header>
      <main>{children}</main>
      {foot && (
        <footer className="page-foot">
          <p>{foot}</p>
        </footer>
      )}
    </div>
  )
}

/** The blue panel with words on one side and a picture on the other. */
export function Panel({ title, picture, className = '', children }: {
  title: string
  picture?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`feature ${className}`.trim()}>
      <div className="feature-text">
        <h1>{title}</h1>
        {children}
      </div>
      <div className="feature-art">{picture && <img src={picture} alt="" />}</div>
    </section>
  )
}
