import { describe, expect, it } from 'vitest'
import { cleanNickname, LIMITS, parseClientMessage, parseServerMessage } from './index.ts'
import type { ClientMessage, ServerMessage } from './index.ts'

const offer = { type: 'offer', sdp: 'v=0' } as const
const candidate = { type: 'candidate', candidate: '', sdpMid: null, sdpMLineIndex: 0 } as const

const clientMessages: ClientMessage[] = [
  { t: 'search', gameId: 'slapball', nickname: 'Asha' },
  { t: 'cancel' },
  { t: 'invite:create', gameId: 'slapball', nickname: 'Asha' },
  { t: 'invite:join', code: 'aB_-9', nickname: 'Asha' },
  { t: 'signal', matchId: 'm1', data: offer },
  { t: 'signal', matchId: 'm1', data: candidate },
  { t: 'connection', matchId: 'm1', ok: false },
]
const serverMessages: ServerMessage[] = [
  { t: 'searching', gameId: 'slapball' },
  { t: 'invite:created', code: 'abc', gameId: 'slapball' },
  { t: 'matched', matchId: 'm1', role: 'host', kind: 'public', gameId: 'slapball', opponent: 'Asha' },
  { t: 'signal', matchId: 'm1', data: { type: 'answer', sdp: 'v=0' } },
  { t: 'peer:left', matchId: 'm1' },
  { t: 'error', code: 'server_full' },
]

describe.each([
  ['client', parseClientMessage, clientMessages],
  ['server', parseServerMessage, serverMessages],
] as const)('%s messages', (_name, parse, messages) => {
  it.each(messages.map((m) => [m.t, m] as const))('accepts %s and drops extra fields', (_t, m) => {
    expect(parse(JSON.stringify({ ...m, extra: 1 }))).toEqual(m)
  })

  it.each(messages.map((m) => [m.t, m] as const))('rejects %s with any field missing or of the wrong type', (_t, m) => {
    for (const key of Object.keys(m)) {
      expect(parse(JSON.stringify({ ...m, [key]: undefined }))).toBeNull()
      expect(parse(JSON.stringify({ ...m, [key]: 7 }))).toBeNull()
      expect(parse(JSON.stringify({ ...m, [key]: ['x'] }))).toBeNull()
    }
  })

  it.each(['', '{', 'null', '[]', '1', '"search"', '{}', '{"t":"__proto__"}', '{"t":"error","code":"toString"}'])(
    'rejects %j',
    (raw) => expect(parse(raw)).toBeNull(),
  )
})

describe('signal data', () => {
  const parse = (data: unknown) => parseClientMessage(JSON.stringify({ t: 'signal', matchId: 'm1', data }))

  it.each([
    [{ type: 'offer', sdp: '' }],
    [{ type: 'rollback', sdp: 'v=0' }],
    [{ ...candidate, candidate: 'x'.repeat(2049) }],
    [{ ...candidate, sdpMid: 'x'.repeat(65) }],
    [{ ...candidate, sdpMid: undefined }],
    [{ ...candidate, sdpMLineIndex: -1 }],
    [{ ...candidate, sdpMLineIndex: 1.5 }],
  ])('rejects %j', (data) => expect(parse(data)).toBeNull())

  it('rejects oversized input', () => {
    expect(parse({ type: 'offer', sdp: 'x'.repeat(LIMITS.serverMessage) })).toBeNull()
  })
})

describe('length caps', () => {
  it('caps ids and raw nicknames', () => {
    const search = (gameId: string, nickname: string) =>
      parseClientMessage(JSON.stringify({ t: 'search', gameId, nickname }))
    expect(search('x'.repeat(65), 'A')).toBeNull()
    expect(search('a b', 'A')).toBeNull()
    expect(search('x', 'A'.repeat(257))).toBeNull()
    expect(search('x', 'A'.repeat(200))).toMatchObject({ nickname: 'A'.repeat(LIMITS.nickname) })
  })
})

describe('cleanNickname', () => {
  it.each([
    ['  Asha \n\t K  ', 'Asha K'],
    ['a\u202eb\u2066c\u0000d\u200be', 'abcde'],
    ['a \u200b b', 'a b'],
    ['', 'Player'],
    ['\u200d\u200d', 'Player'],
    ['\u3164 \u2800', 'Player'],
    ['x'.repeat(40), 'x'.repeat(16)],
    ['x'.repeat(15) + '😀', 'x'.repeat(15)],
    ['क्\u200dष', 'क्\u200dष'],
    ['a\ud800b', 'ab'],
  ])('%j becomes %j', (input, output) => {
    expect(cleanNickname(input)).toBe(output)
    expect(cleanNickname(output)).toBe(output)
  })
})
