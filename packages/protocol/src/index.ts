/** Messages between a browser and the matchmaking server (JSON over WebSocket at /ws). */
export type Role = 'host' | 'guest'
export type MatchKind = 'public' | 'invite'

export type SignalData =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'candidate'; candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }

/** Where to go, and the login for it, when two networks block a direct connection. */
export interface Relay { urls: string[]; username: string; credential: string }

export type ClientMessage =
  | { t: 'search'; gameId: string; nickname: string; page?: number }
  /** Leaves the queue, closes an open invite and clears the failed-pair list. */
  | { t: 'cancel' }
  | { t: 'invite:create'; gameId: string; nickname: string }
  | { t: 'invite:join'; code: string; nickname: string }
  | { t: 'signal'; matchId: string; data: SignalData }
  /** Sent by both sides once the data channels open, or on failure/timeout.
   *  After a failure the client sends `search` again; the server will not re-pair the same two. */
  | { t: 'connection'; matchId: string; ok: boolean }

export type ServerErrorCode = 'bad_message' | 'rate_limited' | 'invite_not_found' | 'unknown_game' | 'server_full' | 'outdated'

export type ServerMessage =
  | { t: 'searching'; gameId: string }
  | { t: 'invite:created'; code: string; gameId: string }
  | { t: 'matched'; matchId: string; role: Role; kind: MatchKind; gameId: string; opponent: string; relay?: Relay }
  | { t: 'signal'; matchId: string; data: SignalData }
  /** Opponent's socket dropped before the pair finished connecting. */
  | { t: 'peer:left'; matchId: string }
  | { t: 'error'; code: ServerErrorCode }

export const LIMITS = {
  nickname: 16,
  chat: 200,
  /** Bytes. */
  serverMessage: 16_384,
  connectTimeoutMs: 10_000,
} as const

/**
 * Sent with every search. The server turns away tabs opened before this version, which would go on
 * being paired with the behaviour of that time. Raise it when such tabs would spoil a match.
 */
export const PAGE_VERSION = 1

export const GAME_IDS = ['slapball', 'air-hockey', 'street-race'] as const
export { parseClientMessage, parseServerMessage, cleanNickname } from './parse.ts'
