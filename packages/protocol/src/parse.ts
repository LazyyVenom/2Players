import { LIMITS } from './index.ts'
import type { ClientMessage, Relay, ServerErrorCode, ServerMessage, SignalData } from './index.ts'

// index.ts and this file import each other, so LIMITS may only be read inside functions.

type Fields = Record<string, unknown>

const ERROR_CODES: Record<ServerErrorCode, true> = {
  bad_message: true,
  rate_limited: true,
  invite_not_found: true,
  unknown_game: true,
  server_full: true,
  outdated: true,
}

function parseObject(raw: string): Fields | null {
  if (typeof raw !== 'string' || raw.length > LIMITS.serverMessage) return null
  try {
    const value: unknown = JSON.parse(raw)
    return isObject(value) ? value : null
  } catch {
    return null
  }
}

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max
}

/** Game ids, match ids and invite codes. */
function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value)
}

/** Longer than LIMITS.nickname because names are cleaned and shortened, not rejected. */
function isRawNickname(value: unknown): value is string {
  return isText(value, 256)
}

function parseSignal(value: unknown): SignalData | null {
  if (!isObject(value)) return null
  const { type, sdp, candidate, sdpMid, sdpMLineIndex } = value
  if (type === 'offer' || type === 'answer') {
    return isText(sdp, LIMITS.serverMessage) && sdp !== '' ? { type, sdp } : null
  }
  if (type !== 'candidate') return null
  // An empty candidate is valid: it marks the end of candidates.
  if (!isText(candidate, 2048)) return null
  if (sdpMid !== null && !isText(sdpMid, 64)) return null
  if (sdpMLineIndex !== null && !isLineIndex(sdpMLineIndex)) return null
  return { type, candidate, sdpMid, sdpMLineIndex }
}

function isLineIndex(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 65_535
}

function parseSignalMessage(m: Fields) {
  const data = parseSignal(m.data)
  return isId(m.matchId) && data ? { t: 'signal' as const, matchId: m.matchId, data } : null
}

/** Without a usable relay the match can still connect directly. */
function parseRelay(value: unknown): Relay | undefined {
  if (!isObject(value)) return undefined
  const { urls, username, credential } = value
  if (!Array.isArray(urls) || !urls.length || urls.length > 4) return undefined
  if (!urls.every((u) => isText(u, 200) && /^turns?:/.test(u))) return undefined
  return isText(username, 200) && isText(credential, 200) ? { urls, username, credential } : undefined
}

export function parseClientMessage(raw: string): ClientMessage | null {
  const m = parseObject(raw)
  if (!m) return null
  switch (m.t) {
    case 'search':
      return isId(m.gameId) && isRawNickname(m.nickname)
        ? { t: 'search', gameId: m.gameId, nickname: cleanNickname(m.nickname), ...(Number.isInteger(m.page) && { page: m.page as number }) }
        : null
    case 'invite:create':
      return isId(m.gameId) && isRawNickname(m.nickname)
        ? { t: 'invite:create', gameId: m.gameId, nickname: cleanNickname(m.nickname) }
        : null
    case 'cancel':
      return { t: 'cancel' }
    case 'invite:join':
      return isId(m.code) && isRawNickname(m.nickname)
        ? { t: 'invite:join', code: m.code, nickname: cleanNickname(m.nickname) }
        : null
    case 'signal':
      return parseSignalMessage(m)
    case 'connection':
      return isId(m.matchId) && typeof m.ok === 'boolean'
        ? { t: 'connection', matchId: m.matchId, ok: m.ok }
        : null
    default:
      return null
  }
}

export function parseServerMessage(raw: string): ServerMessage | null {
  const m = parseObject(raw)
  if (!m) return null
  switch (m.t) {
    case 'searching':
      return isId(m.gameId) ? { t: 'searching', gameId: m.gameId } : null
    case 'invite:created':
      return isId(m.code) && isId(m.gameId) ? { t: 'invite:created', code: m.code, gameId: m.gameId } : null
    case 'matched': {
      const { matchId, role, kind, gameId, opponent } = m
      if (!isId(matchId) || !isId(gameId) || !isRawNickname(opponent)) return null
      if (role !== 'host' && role !== 'guest') return null
      if (kind !== 'public' && kind !== 'invite') return null
      const relay = parseRelay(m.relay)
      return { t: 'matched', matchId, role, kind, gameId, opponent: cleanNickname(opponent), ...(relay && { relay }) }
    }
    case 'signal':
      return parseSignalMessage(m)
    case 'peer:left':
      return isId(m.matchId) ? { t: 'peer:left', matchId: m.matchId } : null
    case 'error':
      return typeof m.code === 'string' && Object.hasOwn(ERROR_CODES, m.code)
        ? { t: 'error', code: m.code as ServerErrorCode }
        : null
    default:
      return null
  }
}

export function cleanNickname(s: string): string {
  const name = String(s)
    .replace(/\s+/g, ' ')
    // Control, bidi and other invisible characters, plus letters that render blank.
    // The zero-width joiners and the emoji selector stay where Hindi, Persian and emoji need them,
    // but not beside plain Latin text, where they only hide that two names differ.
    .replace(/(?![\u200c\u200d\ufe0f])[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Default_Ignorable_Code_Point}\u2800]/gu, '')
    .replace(/(^|[\p{Script=Latin} ])[\u200c\u200d\ufe0f]+/gu, '$1')
    // Long stacks of accents would draw over the rest of the page.
    .replace(/([\p{M}\u200c\u200d]{4})[\p{M}\u200c\u200d]+/gu, '$1')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, LIMITS.nickname)
    .replace(/\p{Cs}/gu, '') // half of an emoji cut by slice
    .trim()
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(name) ? name : 'Player'
}
