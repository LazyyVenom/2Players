import type { Peer } from '@2p/engine'
import { describe as group, expect, test } from 'vitest'
import { initFlow, onlineRequest, reduce, type FlowEvent, type FlowState, type Intent } from './flow.ts'

const peer = {} as Peer
const found: FlowEvent = { type: 'found', peer, side: 1, seed: 7, opponent: 'Riya', gameId: 'slapball' }
const outcome = { winner: 0 as const, score: [3, 1] as [number, number] }

const start = (intent: Intent = { kind: 'public' }, adult: boolean | null = true) =>
  initFlow({ gameId: 'slapball', intent, adult })
const run = (s: FlowState, ...events: FlowEvent[]) => events.reduce(reduce, s)
const tick: FlowEvent = { type: 'tick' }
const online = () => run(start(), { type: 'searching' }, found, tick, tick, tick)

group('age', () => {
  test('nothing is requested online until the player confirms, and AI play is already on', () => {
    const s = start({ kind: 'public' }, null)
    expect(s.phase).toBe('ai')
    expect(onlineRequest(s)).toBeNull()
    expect(onlineRequest(run(s, { type: 'adult', adult: true }))).toEqual({ kind: 'public' })
  })
  test('declining leaves AI only and closes the invite dialog', () => {
    const s = run(start({ kind: 'create' }, null), { type: 'adult', adult: false })
    expect(onlineRequest(s)).toBeNull()
    expect(s.inviteOpen).toBe(false)
    expect(s.phase).toBe('ai')
  })
  test('a match is never accepted without confirmation', () => {
    const s = start({ kind: 'public' }, false)
    expect(run(s, found)).toBe(s)
  })
})

group('public search', () => {
  test('found drops the AI match, counts 3-2-1, then plays online from a new session', () => {
    const ai = run(start(), { type: 'finished', matchNo: 1, outcome })
    let s = run(ai, found)
    expect(s).toMatchObject({ phase: 'countdown', count: 3, matchNo: 2, outcome: null })
    expect(onlineRequest(s)).toBeNull()
    s = run(s, tick, tick)
    expect(s).toMatchObject({ phase: 'countdown', count: 1 })
    expect(run(s, tick).phase).toBe('online')
  })
  test('playing the AI again keeps the same request', () => {
    const s = run(start(), { type: 'finished', matchNo: 1, outcome }, { type: 'play-ai-again' })
    expect(s).toMatchObject({ matchNo: 2, outcome: null, attempt: 1 })
    expect(onlineRequest(s)).toEqual({ kind: 'public' })
  })
  test('a failed connection does not ask again, because the search resumes by itself', () => {
    const s = run(start(), { type: 'connect-failed', kind: 'public' })
    expect(s).toMatchObject({ phase: 'ai', matchNo: 1, attempt: 1, problem: null })
    expect(s.notice).toEqual({ kind: 'connect-failed' })
  })
  test('offline keeps the AI match and clears once the server answers', () => {
    const s = run(start(), { type: 'offline' })
    expect(s).toMatchObject({ phase: 'ai', link: 'offline', matchNo: 1 })
    expect(run(s, { type: 'searching' }).link).toBe('accepted')
  })
  test('an error after the request was accepted is ignored', () => {
    expect(run(start(), { type: 'searching' }, { type: 'refused', code: 'rate_limited' }).link).toBe('accepted')
    expect(run(start(), { type: 'refused', code: 'server_full' }).link).toEqual({ refused: 'server_full' })
  })
})

group('online match', () => {
  test('a result from an old session is ignored', () => {
    expect(run(online(), { type: 'finished', matchNo: 1, outcome }).phase).toBe('online')
    expect(run(online(), { type: 'finished', matchNo: 2, outcome }).phase).toBe('results')
  })
  test('opponent leaving mid-match returns to the AI and searches again', () => {
    const s = run(online(), { type: 'opponent-left' })
    expect(s).toMatchObject({ phase: 'ai', matchNo: 3, match: null, notice: { kind: 'left', name: 'Riya' } })
    expect(onlineRequest(s)).toEqual({ kind: 'public' })
  })
  test('opponent leaving on the results keeps the results but ends rematches', () => {
    const s = run(online(), { type: 'finished', matchNo: 2, outcome }, { type: 'opponent-left' })
    expect(s).toMatchObject({ phase: 'results', opponentGone: true, outcome })
    expect(run(s, { type: 'ask-rematch' }).rematch).toBe('none')
  })
  test('a rematch offer that arrives before our own result is kept', () => {
    const s = run(online(), { type: 'rematch-offered' }, { type: 'finished', matchNo: 2, outcome })
    expect(s.rematch).toBe('offered')
  })
  test('an agreed rematch is a new session with the same peer and a new shared seed', () => {
    const s = run(online(), { type: 'finished', matchNo: 2, outcome }, { type: 'ask-rematch' }, { type: 'rematch-agreed' })
    expect(s).toMatchObject({ phase: 'countdown', count: 3, matchNo: 3, outcome: null, rematch: 'agreed' })
    expect(s.match).toEqual({ peer, side: 1, seed: 8, opponent: 'Riya' })
  })
  test('find another drops the peer and searches', () => {
    const s = run(online(), { type: 'finished', matchNo: 2, outcome }, { type: 'find-anyone' })
    expect(s).toMatchObject({ phase: 'ai', match: null, outcome: null, notice: null })
    expect(onlineRequest(s)).toEqual({ kind: 'public' })
  })
})

group('invites', () => {
  test('creating shows the code, and closing the dialog keeps waiting', () => {
    const s = run(start({ kind: 'create' }), { type: 'invite', code: 'abc' }, { type: 'show-invite', open: false })
    expect(s).toMatchObject({ inviteCode: 'abc', inviteOpen: false })
    expect(onlineRequest(s)).toEqual({ kind: 'create' })
  })
  test('a failed join can be retried with the same code or swapped for the queue', () => {
    const s = run(start({ kind: 'join', code: 'abc' }), { type: 'connect-failed', kind: 'invite' })
    expect(s.problem).toBe('connect-failed')
    expect(run(s, { type: 'retry' })).toMatchObject({ problem: null, attempt: 2, intent: { kind: 'join', code: 'abc' } })
    expect(onlineRequest(run(s, { type: 'find-anyone' }))).toEqual({ kind: 'public' })
  })
  test('an unknown invite is reported only to someone joining one', () => {
    const refused: FlowEvent = { type: 'refused', code: 'invite_not_found' }
    expect(run(start({ kind: 'join', code: 'abc' }), refused).problem).toBe('not-found')
    expect(run(start(), refused).problem).toBeNull()
  })
  test('after a friend leaves, the search is public', () => {
    const s = run(start({ kind: 'join', code: 'abc' }), found, { type: 'opponent-left' })
    expect(onlineRequest(s)).toEqual({ kind: 'public' })
  })
})
