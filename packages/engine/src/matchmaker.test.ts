import { PAGE_VERSION, type ServerMessage } from '@2p/protocol'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMatchmaker, type MatchmakerEvent } from './matchmaker.ts'
import type { ConnectOptions } from './rtc.ts'
import { linkPair } from './testing.ts'

class FakeSocket {
  static OPEN = 1
  static all: FakeSocket[] = []
  readyState = 0
  sent: any[] = []
  onopen?: () => void
  onmessage?: (e: { data: unknown }) => void
  onclose?: () => void
  constructor() { FakeSocket.all.push(this) }
  send(data: string) { this.sent.push(JSON.parse(data)) }
  close() { this.drop() }
  open() { this.readyState = 1; this.onopen?.() }
  drop() { this.readyState = 3; this.onclose?.() }
  say(msg: ServerMessage) { this.onmessage?.({ data: JSON.stringify(msg) }) }
}

beforeEach(() => {
  vi.useFakeTimers()
  FakeSocket.all = []
  vi.stubGlobal('WebSocket', FakeSocket)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const attempts: { o: ConnectOptions; signals: unknown[]; aborted: boolean }[] = []
  const mm = createMatchmaker({ url: 'ws://x/ws', iceServers: [] }, (o) => {
    const attempt = { o, signals: [] as unknown[], aborted: false }
    attempts.push(attempt)
    return { signal: (d) => attempt.signals.push(d), abort: () => { attempt.aborted = true } }
  })
  const events: MatchmakerEvent[] = []
  mm.on((e) => events.push(e))
  return { mm, attempts, events, types: () => events.map((e) => e.type), socket: () => FakeSocket.all.at(-1)! }
}

const matched = (matchId: string, kind: 'public' | 'invite' = 'public', role: 'host' | 'guest' = 'host'): ServerMessage =>
  ({ t: 'matched', matchId, role, kind, gameId: 'slapball', opponent: 'Bo' })
const search = { t: 'search', gameId: 'slapball', nickname: 'Al', page: PAGE_VERSION }
const candidate = { type: 'candidate', candidate: 'c', sdpMid: '0', sdpMLineIndex: 0 } as const

describe('matchmaker', () => {
  it('searches, connects and reports the match', () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().open()
    t.socket().say({ t: 'searching', gameId: 'slapball' })
    t.socket().say(matched('m1', 'public', 'guest'))
    t.socket().say({ t: 'signal', matchId: 'm1', data: candidate })
    t.socket().say({ t: 'signal', matchId: 'old', data: candidate })
    expect(t.attempts[0]!.signals).toEqual([candidate])
    t.attempts[0]!.o.onOpen(linkPair().guest, 42)
    expect(t.events[1]).toMatchObject({ type: 'found', side: 1, seed: 42, opponent: 'Bo', kind: 'public' })
    expect(t.socket().sent).toEqual([search, { t: 'connection', matchId: 'm1', ok: true }])
    t.socket().say({ t: 'peer:left', matchId: 'm1' }) // after opening: ignored
    expect(t.types()).toEqual(['searching', 'found'])
  })

  it('resumes the search after a failed public pair, without cancelling', () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().open()
    t.socket().say(matched('m1'))
    t.attempts[0]!.o.onFail()
    expect(t.socket().sent).toEqual([search, { t: 'connection', matchId: 'm1', ok: false }, search])
    expect(t.events).toEqual([{ type: 'connect-failed', kind: 'public' }])
  })

  it('treats peer:left before opening as a failure at once', () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().open()
    t.socket().say(matched('m1'))
    t.socket().say({ t: 'peer:left', matchId: 'other' })
    expect(t.events).toEqual([])
    t.socket().say({ t: 'peer:left', matchId: 'm1' })
    expect(t.attempts[0]!.aborted).toBe(true)
    expect(t.types()).toEqual(['connect-failed'])
    expect(t.socket().sent.at(-1)).toEqual(search)
  })

  it('switches to a newer match while still connecting', () => {
    const t = setup()
    t.mm.createInvite('slapball', 'Al')
    t.socket().open()
    t.socket().say({ t: 'invite:created', code: 'abc', gameId: 'slapball' })
    t.socket().say(matched('m1', 'invite'))
    t.socket().say(matched('m2', 'invite'))
    expect(t.attempts[0]!.aborted).toBe(true)
    t.attempts[1]!.o.onOpen(linkPair().host, 1)
    expect(t.types()).toEqual(['invite', 'found'])
  })

  it('keeps an invite open for a retry, but a failed join ends', () => {
    const owner = setup()
    owner.mm.createInvite('slapball', 'Al')
    owner.socket().open()
    owner.socket().say({ t: 'invite:created', code: 'abc', gameId: 'slapball' })
    owner.socket().say(matched('m1', 'invite'))
    owner.attempts[0]!.o.onFail()
    owner.socket().say(matched('m2', 'invite'))
    expect(owner.attempts).toHaveLength(2)
    expect(owner.socket().sent.filter((m) => m.t === 'invite:create')).toHaveLength(1)

    const friend = setup()
    friend.mm.joinInvite('abc', 'Bo')
    friend.socket().open()
    friend.socket().say(matched('m1', 'invite', 'guest'))
    friend.attempts[0]!.o.onFail()
    expect(friend.events).toEqual([{ type: 'connect-failed', kind: 'invite' }])
    expect(friend.socket().sent.at(-1)).toEqual({ t: 'connection', matchId: 'm1', ok: false })
  })

  it('reconnects with backoff and resumes', async () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().drop()
    await vi.advanceTimersByTimeAsync(500)
    t.socket().drop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(FakeSocket.all).toHaveLength(3)
    t.socket().open()
    expect(t.socket().sent).toEqual([search])
    t.socket().say({ t: 'searching', gameId: 'slapball' })
    expect(t.types()).toEqual(['offline', 'searching'])
  })

  it('refuses a match that arrives after cancelling', () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().open()
    t.mm.cancel()
    t.socket().say(matched('m1'))
    expect(t.attempts).toHaveLength(0)
    expect(t.socket().sent.slice(1)).toEqual([{ t: 'cancel' }, { t: 'connection', matchId: 'm1', ok: false }])
  })

  it('retries when the server is busy, and stops on a bad invite', async () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().open()
    t.socket().say({ t: 'error', code: 'server_full' })
    await vi.advanceTimersByTimeAsync(600)
    expect(t.socket().sent).toEqual([search, search])
    t.mm.joinInvite('nope', 'Al')
    t.socket().say({ t: 'error', code: 'invite_not_found' })
    const count = t.socket().sent.length
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.socket().sent).toHaveLength(count)
    expect(t.events.at(-1)).toEqual({ type: 'error', code: 'invite_not_found' })
  })

  it('goes quiet after destroy', async () => {
    const t = setup()
    t.mm.search('slapball', 'Al')
    t.socket().open()
    t.mm.destroy()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(FakeSocket.all).toHaveLength(1)
    expect(t.events).toEqual([])
  })
})
