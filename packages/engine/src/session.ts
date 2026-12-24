import type { Hud, Input, Result, Side, Point } from './types.ts'

/** What the web app sees of a running match, whether against the AI or a person. */
export interface MatchSession {
  readonly kind: 'ai' | 'online'
  readonly side: Side
  start(): void
  /** Stops the loop and releases listeners. Does not close the peer. */
  destroy(): void
  /** Touch buttons call this; the keyboard is handled by the session. */
  setTouchInput(input: Input): void
  /** Against the AI only: online, one player cannot stop the clock for both. */
  togglePause(): void
  /** Against the AI only: cuts a countdown or the pause after a goal short. */
  skip(): void
  /** Where each player's speech bubble points, as shares of the drawing's width and height. */
  heads(): [Point, Point] | null
  /** Called when score, whole second, banner, pause or result changes, not every frame. */
  subscribe(fn: (view: MatchView) => void): () => void
}

export interface MatchView { hud: Hud; result: Result; paused: 'opponent-away' | 'self' | null }

export interface ChatLine { id: number; from: 'me' | 'them'; text: string }
export type PeerStatus = 'connecting' | 'open' | 'failed' | 'closed'

/** One WebRTC connection. Survives rematches. */
export interface Peer {
  readonly status: PeerStatus
  onStatus(fn: (s: PeerStatus) => void): () => void
  sendChat(text: string): boolean
  onChat(fn: (line: ChatLine) => void): () => void
  offerRematch(): void
  onRematch(fn: (state: 'offered-by-them' | 'agreed') => void): () => void
  /** Tells the opponent who we play as, so the countdown can show it. */
  sendCharacter(index: number): void
  /** Also reports a character that has already arrived. */
  onCharacter(fn: (index: number) => void): () => void
  close(): void
}
