import type { ReactNode } from 'react'

/** Covers the pitch when nothing is in play: a player on yellow, words on blue. */
export function Board({ picture, labelledBy, cheer, children }: {
  picture?: string
  labelledBy?: string
  /** The player in the picture has won. */
  cheer?: boolean
  children: ReactNode
}) {
  return (
    <section className="board" data-cheer={cheer || undefined} aria-labelledby={labelledBy}>
      <div className="board-picture">{picture && <img src={picture} alt="" />}</div>
      <div className="board-text">{children}</div>
    </section>
  )
}
