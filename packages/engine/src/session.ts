import type { Hud, Input, Result, Side } from './types.ts'

/** What the web app sees of a running match, whether against the AI or a person. */
export interface MatchSession {
  readonly kind: 'ai' | 'online'
  readonly side: Side
  start(): void
  /** Stops the loop and releases listeners. Does not close the peer. */
  destroy(): void
  /** Touch buttons call this; the keyboard is handled by the session. */
  setTouchInput(input: Input): void
  /** Called when score, whole second, banner, pause or result changes, not every frame. */
  subscribe(fn: (view: MatchView) => void): () => void
}

export interface MatchView { hud: Hud; result: Result; paused: 'opponent-away' | null }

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
  close(): void
}
