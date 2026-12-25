import type { Peer, Side } from '@2p/engine'
import type { MatchKind, ServerErrorCode } from '@2p/protocol'

/** What the player wants online. It outlives AI matches and failed connections. */
export type Intent = { kind: 'public' } | { kind: 'create' } | { kind: 'join'; code: string }

export interface Outcome {
  winner: Side | null
  score: [number, number]
  /** Shown in place of the score. */
  summary?: string
}

export interface FlowState {
  phase: 'ai' | 'countdown' | 'online' | 'results'
  gameId: string
  /** Changes whenever a new match session is needed. */
  matchNo: number
  intent: Intent
  /** Bumped to send the same request to the server again. */
  attempt: number
  /** Whether the player is 18 or older. null until asked. */
  adult: boolean | null
  link: 'asking' | 'accepted' | 'offline' | { refused: ServerErrorCode }
  inviteCode: string | null
  inviteOpen: boolean
  /** An invite that needs a decision from the player. */
  problem: 'connect-failed' | 'not-found' | null
  notice: { kind: 'left'; name: string } | { kind: 'connect-failed' } | null
  outcome: Outcome | null
  count: number
  match: { peer: Peer; side: Side; seed: number; opponent: string } | null
  opponentGone: boolean
  rematch: 'none' | 'asked' | 'offered' | 'agreed'
}

export type FlowEvent =
  | { type: 'adult'; adult: boolean }
  | { type: 'ask-age' }
  | { type: 'searching' }
  | { type: 'offline' }
  | { type: 'refused'; code: ServerErrorCode }
  | { type: 'invite'; code: string }
  | { type: 'connect-failed'; kind: MatchKind }
  | { type: 'found'; peer: Peer; side: Side; seed: number; opponent: string; gameId: string }
  | { type: 'tick' }
  | { type: 'finished'; matchNo: number; outcome: Outcome }
  | { type: 'opponent-left' }
  | { type: 'rematch-offered' }
  | { type: 'rematch-agreed' }
  | { type: 'ask-rematch' }
  | { type: 'play-ai-again' }
  | { type: 'play-friend' }
  | { type: 'show-invite'; open: boolean }
  | { type: 'find-anyone' }
  | { type: 'retry' }

export function initFlow(o: { gameId: string; intent: Intent; adult: boolean | null }): FlowState {
  return {
    ...o,
    phase: 'ai',
    matchNo: 1,
    attempt: 1,
    link: 'asking',
    inviteCode: null,
    inviteOpen: o.intent.kind === 'create',
    problem: null,
    notice: null,
    outcome: null,
    count: 0,
    match: null,
    opponentGone: false,
    rematch: 'none',
  }
}

/** What the server should be working on now, or null for nothing. */
export function onlineRequest(s: FlowState): Intent | null {
  return s.phase === 'ai' && s.adult === true ? s.intent : null
}

function backToAi(s: FlowState): FlowState {
  return {
    ...s,
    phase: 'ai',
    matchNo: s.matchNo + 1,
    intent: { kind: 'public' },
    link: 'asking',
    inviteCode: null,
    inviteOpen: false,
    problem: null,
    notice: null,
    outcome: null,
    match: null,
    opponentGone: false,
    rematch: 'none',
  }
}

export function reduce(s: FlowState, e: FlowEvent): FlowState {
  switch (e.type) {
    case 'adult':
      return { ...s, adult: e.adult, inviteOpen: s.inviteOpen && e.adult }
    case 'ask-age':
      return { ...s, adult: null }

    case 'searching':
      return { ...s, link: 'accepted' }
    case 'offline':
      return { ...s, link: 'offline' }
    case 'refused':
      if (e.code === 'invite_not_found') return s.intent.kind === 'join' ? { ...s, problem: 'not-found' } : s
      // Once a request is accepted, a stray error does not undo it.
      return s.link === 'accepted' ? s : { ...s, link: { refused: e.code } }
    case 'invite':
      return s.intent.kind === 'create' ? { ...s, link: 'accepted', inviteCode: e.code } : s
    case 'connect-failed':
      if (e.kind === 'public') return { ...s, link: 'accepted', notice: { kind: 'connect-failed' } }
      return s.intent.kind === 'public' ? s : { ...s, inviteOpen: false, problem: 'connect-failed' }

    case 'found':
      if (!onlineRequest(s)) return s
      return {
        ...backToAi(s),
        phase: 'countdown',
        count: 3,
        gameId: e.gameId,
        match: { peer: e.peer, side: e.side, seed: e.seed, opponent: e.opponent },
      }
    case 'tick':
      if (s.phase !== 'countdown') return s
      return s.count > 1 ? { ...s, count: s.count - 1 } : { ...s, count: 0, phase: 'online' }

    case 'finished':
      if (e.matchNo !== s.matchNo) return s
      if (s.phase === 'ai') return { ...s, outcome: e.outcome }
      if (s.phase !== 'online') return s
      return { ...s, phase: 'results', outcome: e.outcome, rematch: s.rematch === 'offered' ? 'offered' : 'none' }

    case 'opponent-left':
      if (!s.match) return s
      if (s.phase === 'results') return { ...s, opponentGone: true, rematch: 'none' }
      return { ...backToAi(s), notice: { kind: 'left', name: s.match.opponent } }

    case 'rematch-offered':
      // The opponent can see the result, and ask, a moment before we do.
      return s.match && s.rematch !== 'asked' ? { ...s, rematch: 'offered' } : s
    case 'ask-rematch':
      return s.phase === 'results' && !s.opponentGone ? { ...s, rematch: 'asked' } : s
    case 'rematch-agreed':
      if (!s.match) return s
      return {
        ...s,
        phase: 'countdown',
        count: 3,
        matchNo: s.matchNo + 1,
        // Both browsers do this, so they still agree on the seed.
        match: { ...s.match, seed: s.match.seed + 1 },
        outcome: null,
        rematch: 'agreed',
      }

    case 'play-ai-again':
      return s.phase === 'ai' ? { ...s, matchNo: s.matchNo + 1, outcome: null } : s
    case 'play-friend':
      if (s.phase !== 'ai') return s
      return { ...s, intent: { kind: 'create' }, inviteOpen: true, inviteCode: null, notice: null, problem: null }
    case 'show-invite':
      return { ...s, inviteOpen: e.open }
    case 'find-anyone':
      if (s.phase !== 'ai') return backToAi(s)
      return { ...s, intent: { kind: 'public' }, link: 'asking', inviteCode: null, inviteOpen: false, problem: null }
    case 'retry':
      // The server and engine keep a failed invite open, so its creator only has to go on waiting.
      if (s.intent.kind === 'create') return { ...s, problem: null, inviteOpen: true }
      return { ...s, problem: null, link: 'asking', attempt: s.attempt + 1 }
  }
}
