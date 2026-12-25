import { expect, test } from 'vitest'
import { parseStun } from './match/config.ts'
import { matchRoute } from './router.tsx'

test('routes', () => {
  expect(matchRoute('/')).toEqual({ page: 'home' })
  expect(matchRoute('/terms')).toEqual({ page: 'terms' })
  expect(matchRoute('/play/slapball')).toEqual({ page: 'play', game: 'slapball', friend: false })
  expect(matchRoute('/play/slapball?friend')).toEqual({ page: 'play', game: 'slapball', friend: true })
  expect(matchRoute('/i/Ab-_9')).toEqual({ page: 'invite', code: 'Ab-_9', game: null })
  expect(matchRoute('/i/Ab-_9?game=air-hockey')).toEqual({ page: 'invite', code: 'Ab-_9', game: 'air-hockey' })
})

test('anything else is not found', () => {
  for (const url of ['/play', '/i', '/i/a%20b', '/terms/x', '/play/a/b', '/nope']) {
    expect(matchRoute(url), url).toEqual({ page: 'missing' })
  }
})

test('STUN list: default, custom, none', () => {
  expect(parseStun(undefined)).toHaveLength(1)
  expect(parseStun('stun:a:1, stun:b:2')).toEqual([{ urls: ['stun:a:1', 'stun:b:2'] }])
  expect(parseStun('')).toEqual([])
})
