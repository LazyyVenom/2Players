import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ServerMessage } from '@2p/protocol'
import { Matchmaker } from './matchmaker.ts'
import type { Client } from './matchmaker.ts'

const gameId = 'slapball'
const signal = { type: 'offer', sdp: 'v=0' } as const
let mm: Matchmaker

type Player = { client: Client; sent: ServerMessage[] }

function player(country?: string): Player {
  const sent: ServerMessage[] = []
  return { client: mm.add((m) => sent.push(m), undefined, country), sent }
}
const search = (...players: Player[]) =>
  players.forEach((p) => mm.handle(p.client, { t: 'search', gameId, nickname: `n${p.client.id}` }))
const cancel = (p: Player) => mm.handle(p.client, { t: 'cancel' })
const last = (p: Player) => p.sent.at(-1)
function matchOf(p: Player) {
  const message = p.sent.findLast((m) => m.t === 'matched')
  if (!message) throw new Error('not matched')
  return message
}
const report = (p: Player, ok: boolean) => mm.handle(p.client, { t: 'connection', matchId: matchOf(p).matchId, ok })
function invite(p: Player): string {
  mm.handle(p.client, { t: 'invite:create', gameId, nickname: 'Owner' })
  const message = last(p)
  if (message?.t !== 'invite:created') throw new Error('no invite')
  return message.code
}
const join = (p: Player, code: string) => mm.handle(p.client, { t: 'invite:join', code, nickname: 'Friend' })

beforeEach(() => {
  vi.useFakeTimers()
  mm = new Matchmaker({ inviteTtlMs: 1000, matchTimeoutMs: 100 })
})
afterEach(() => vi.useRealTimers())

describe('public queue', () => {
  it('pairs two players with the longest waiting one as host', () => {
    const [a, b] = [player(), player()]
    search(a, b)
    expect(a.sent[0]).toEqual({ t: 'searching', gameId })
    expect(last(a)).toMatchObject({ t: 'matched', role: 'host', kind: 'public', opponent: `n${b.client.id}` })
    expect(last(b)).toMatchObject({ t: 'matched', role: 'guest', matchId: matchOf(a).matchId })
  })

  it('looks for someone close by first, then further away', () => {
    const [india, japan, brazil, india2] = [player('IN'), player('JP'), player('BR'), player('IN')]
    search(brazil, japan, india)
    expect(mm.sizes()).toMatchObject({ queued: 3 })
    search(india2)
    expect(matchOf(india2).matchId).toBe(matchOf(india).matchId)
    const nepal = player('NP')
    search(nepal)
    expect(mm.sizes()).toMatchObject({ queued: 3 })
    vi.advanceTimersByTime(3000)
    expect(matchOf(nepal).matchId).toBe(matchOf(japan).matchId)
    const kenya = player('KE')
    search(kenya)
    expect(mm.sizes()).toMatchObject({ queued: 2 })
    vi.advanceTimersByTime(3000)
    expect(matchOf(kenya).matchId).toBe(matchOf(brazil).matchId)
    expect(mm.sizes()).toMatchObject({ queued: 0 })
  })

  it('does not queue a player twice', () => {
    const a = player()
    search(a, a)
    expect(mm.sizes()).toMatchObject({ queued: 1, matches: 0 })
    expect(mm.stats.searches).toBe(1)
  })

  it('does not pair a failed pair again, and lets others past them', () => {
    const [a, b, c, d] = [player(), player(), player(), player()]
    search(a, b)
    report(a, false)
    report(b, false)
    search(b, a)
    expect(mm.sizes()).toMatchObject({ queued: 2, matches: 0 })
    search(c, d)
    // a has searched longest, although b came back to the queue first.
    expect(matchOf(c)).toMatchObject({ role: 'guest', opponent: `n${a.client.id}` })
    expect(matchOf(d)).toMatchObject({ role: 'guest', opponent: `n${b.client.id}` })
    expect(mm.stats).toEqual({ searches: 4, pairs: 3, connectionsOk: 0, connectionsFailed: 1 })
  })

  it('allows the pair again once both have cancelled', () => {
    const [a, b] = [player(), player()]
    search(a, b)
    report(a, false)
    cancel(a)
    search(a, b)
    expect(mm.sizes().queued).toBe(2)
    cancel(a)
    cancel(b)
    search(a, b)
    expect(mm.sizes()).toMatchObject({ queued: 0, matches: 1 })
  })

  it('rejects unknown games without losing the current place', () => {
    const a = player()
    search(a)
    mm.handle(a.client, { t: 'search', gameId: 'chess', nickname: 'x' })
    expect(last(a)).toEqual({ t: 'error', code: 'unknown_game' })
    expect(mm.sizes().queued).toBe(1)
  })
})

describe('matches', () => {
  it('forwards signals only between members', () => {
    const [a, b, c] = [player(), player(), player()]
    search(a, b)
    const { matchId } = matchOf(a)
    const before = [a.sent.length, b.sent.length]
    mm.handle(c.client, { t: 'signal', matchId, data: signal })
    expect([a.sent.length, b.sent.length]).toEqual(before)
    mm.handle(a.client, { t: 'signal', matchId, data: signal })
    expect(last(b)).toEqual({ t: 'signal', matchId, data: signal })
    expect(a.sent.length).toBe(before[0])
  })

  it('ends once both report success, after which a drop is silent', () => {
    const [a, b] = [player(), player()]
    search(a, b)
    report(a, true)
    report(a, true)
    expect(mm.sizes().matches).toBe(1)
    report(b, true)
    expect(mm.sizes().matches).toBe(0)
    expect(mm.stats.connectionsOk).toBe(1)
    mm.remove(a.client)
    expect(last(b)?.t).toBe('matched')
  })

  it.each(['drop', 'cancel', 'search'])('tells the opponent on %s before both have reported', (how) => {
    const [a, b] = [player(), player()]
    search(a, b)
    report(b, true)
    if (how === 'drop') mm.remove(a.client)
    if (how === 'cancel') cancel(a)
    if (how === 'search') search(a)
    expect(last(b)).toEqual({ t: 'peer:left', matchId: matchOf(b).matchId })
    expect(mm.stats.connectionsFailed).toBe(1)
  })

  it('counts a match nobody reports on as failed', () => {
    const [a, b] = [player(), player()]
    search(a, b)
    vi.advanceTimersByTime(100)
    expect(mm.sizes().matches).toBe(0)
    expect(mm.stats.connectionsFailed).toBe(1)
    search(a, b)
    expect(mm.sizes().queued).toBe(2)
  })
})

describe('invites', () => {
  it('pairs the friend with the creator as host, and only once', () => {
    const [a, b, c] = [player(), player(), player()]
    const code = invite(a)
    expect(code).toMatch(/^[\w-]{22}$/)
    join(b, code)
    expect(last(a)).toMatchObject({ t: 'matched', role: 'host', kind: 'invite', opponent: 'Friend' })
    expect(last(b)).toMatchObject({ t: 'matched', role: 'guest', kind: 'invite', opponent: 'Owner' })
    join(c, code)
    expect(last(c)).toEqual({ t: 'error', code: 'invite_not_found' })
    report(a, true)
    report(b, true)
    join(c, code)
    expect(last(c)).toEqual({ t: 'error', code: 'invite_not_found' })
    expect(mm.sizes().invites).toBe(0)
  })

  it.each(['expiry', 'cancel', 'search', 'new invite', 'drop'])('stops working after %s', (how) => {
    const [a, b] = [player(), player()]
    const code = invite(a)
    if (how === 'expiry') vi.advanceTimersByTime(1000)
    if (how === 'cancel') cancel(a)
    if (how === 'search') search(a)
    if (how === 'new invite') invite(a)
    if (how === 'drop') mm.remove(a.client)
    join(b, code)
    expect(last(b)).toEqual({ t: 'error', code: 'invite_not_found' })
  })

  it('cannot be joined by its creator', () => {
    const a = player()
    join(a, invite(a))
    expect(last(a)).toEqual({ t: 'error', code: 'invite_not_found' })
    expect(mm.sizes().invites).toBe(1)
  })

  it('reopens after a failed connection so the friend can retry', () => {
    const [a, b] = [player(), player()]
    const code = invite(a)
    join(b, code)
    report(b, false)
    report(a, false)
    join(b, code)
    expect(mm.stats.pairs).toBe(2)
    cancel(a)
    join(b, code)
    expect(last(b)).toEqual({ t: 'error', code: 'invite_not_found' })
  })

  it('does not publicly pair two friends who could not connect', () => {
    const [a, b] = [player(), player()]
    join(b, invite(a))
    report(a, false)
    search(a, b)
    expect(mm.sizes()).toEqual({ clients: 2, queued: 2, invites: 0, matches: 0 })
  })
})

it('counts the people in a game, during a match too, and says nothing while there are only a few', () => {
  const [a, b, c, d] = [player(), player(), player(), player()]
  search(a, b, c)
  report(a, true)
  report(b, true)
  player() // connected, but not playing
  expect(mm.players()).toEqual({})
  invite(d)
  expect(mm.players()).toEqual({ [gameId]: 4 })
  cancel(c)
  expect(mm.players()).toEqual({})
})

it('holds nothing, including timers, after everyone has gone', () => {
  const players = Array.from({ length: 6 }, player)
  const [a, b, c, d, e, f] = players as [Player, Player, Player, Player, Player, Player]
  search(a, b, c)
  invite(d)
  join(f, invite(e))
  players.forEach((p) => mm.remove(p.client))
  expect(mm.sizes()).toEqual({ clients: 0, queued: 0, invites: 0, matches: 0 })
  expect(vi.getTimerCount()).toBe(0)
})
