import { afterEach, expect, it } from 'vitest'
import { PAGE_VERSION, parseServerMessage } from '@2p/protocol'
import type { ClientMessage, ServerMessage } from '@2p/protocol'
import { WebSocket } from 'ws'
import { startServer } from './server.ts'
import type { RunningServer, ServerOptions } from './server.ts'

const gameId = 'slapball'
const servers: RunningServer[] = []
const sockets: WebSocket[] = []

async function start(options: ServerOptions = {}) {
  const server = await startServer({ port: 0, log: () => {}, shutdownGraceMs: 100, ...options })
  servers.push(server)
  return server
}
afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.terminate()
  await Promise.all(servers.splice(0).map((s) => s.stop()))
})

async function connect(server: RunningServer, options: { origin?: string; autoPong?: boolean } = {}) {
  const socket = new WebSocket(`ws://localhost:${server.port}/ws`, options)
  sockets.push(socket)
  const inbox: ServerMessage[] = []
  let wake = () => {}
  socket.on('message', (data) => {
    const message = parseServerMessage(data.toString())
    if (!message) throw new Error(`server sent an invalid message: ${data}`)
    inbox.push(message)
    wake()
  })
  const closed = new Promise<number>((resolve) => socket.on('close', resolve))
  await new Promise((resolve, reject) => socket.on('open', resolve).on('error', reject))
  return {
    socket,
    closed,
    send: (message: ClientMessage) => socket.send(JSON.stringify(message)),
    search: () => socket.send(JSON.stringify({ t: 'search', gameId, nickname: 'Asha', page: PAGE_VERSION })),
    async next(): Promise<ServerMessage> {
      while (!inbox.length) await new Promise<void>((resolve) => (wake = resolve))
      return inbox.shift()!
    },
  }
}
type Connection = Awaited<ReturnType<typeof connect>>

async function nextMatch(c: Connection) {
  const message = await c.next()
  if (message.t !== 'matched') throw new Error(`expected matched, got ${message.t}`)
  return message
}

async function pair(server: RunningServer) {
  const [a, b] = [await connect(server), await connect(server)]
  a.search()
  expect(await a.next()).toEqual({ t: 'searching', gameId })
  b.search()
  await b.next()
  const { matchId, role } = await nextMatch(a)
  expect(role).toBe('host')
  expect(await nextMatch(b)).toMatchObject({ matchId, role: 'guest' })
  return { a, b, matchId }
}

it('answers the health check and nothing else', async () => {
  const { port } = await start()
  expect((await fetch(`http://localhost:${port}/healthz`)).status).toBe(200)
  expect((await fetch(`http://localhost:${port}/`)).status).toBe(404)
})

it('pairs two sockets, forwards signals between them and ignores outsiders', async () => {
  const server = await start()
  const { a, b, matchId } = await pair(server)
  const outsider = await connect(server)
  outsider.send({ t: 'signal', matchId, data: { type: 'offer', sdp: 'intruder' } })
  outsider.send({ t: 'cancel' })
  // An unknown game gets a reply, which shows the outsider's signal was processed first.
  outsider.send({ t: 'search', gameId: 'chess', nickname: 'x', page: PAGE_VERSION })
  expect(await outsider.next()).toEqual({ t: 'error', code: 'unknown_game' })
  const offer = { t: 'signal', matchId, data: { type: 'offer', sdp: 'real' } } as const
  a.send(offer)
  expect(await b.next()).toEqual(offer)
})

it('forgets a queued player who disconnects', async () => {
  const server = await start()
  const [a, b] = [await connect(server), await connect(server)]
  a.search()
  await a.next()
  a.socket.close()
  await a.closed
  await expect.poll(() => server.matchmaker.sizes().clients).toBe(1)
  b.search()
  await b.next()
  expect(server.matchmaker.sizes()).toMatchObject({ clients: 1, queued: 1, matches: 0 })
})

it('sends peer:left when the opponent drops while connecting', async () => {
  const { a, b, matchId } = await pair(await start())
  a.socket.terminate()
  expect(await b.next()).toEqual({ t: 'peer:left', matchId })
})

it('does not pair a failed pair again', async () => {
  const server = await start()
  const { a, b, matchId } = await pair(server)
  for (const c of [a, b]) {
    c.send({ t: 'connection', matchId, ok: false })
    c.search()
    expect(await c.next()).toEqual({ t: 'searching', gameId })
  }
  expect(server.matchmaker.sizes()).toMatchObject({ queued: 2, matches: 0 })
  const c = await connect(server)
  c.search()
  expect(await nextMatch(a)).toMatchObject({ role: 'host' })
})

it('connects friends through an invite', async () => {
  const server = await start()
  const [a, b] = [await connect(server), await connect(server)]
  a.send({ t: 'invite:create', gameId, nickname: 'Asha' })
  const created = await a.next()
  if (created.t !== 'invite:created') throw new Error(created.t)
  b.send({ t: 'invite:join', code: 'wrong', nickname: 'Ben' })
  expect(await b.next()).toEqual({ t: 'error', code: 'invite_not_found' })
  b.send({ t: 'invite:join', code: created.code, nickname: 'Ben' })
  expect(await nextMatch(a)).toMatchObject({ kind: 'invite', role: 'host', opponent: 'Ben' })
  expect(await nextMatch(b)).toMatchObject({ kind: 'invite', role: 'guest', opponent: 'Asha' })
})

it('survives malformed input and closes on oversized input', async () => {
  const server = await start()
  const a = await connect(server)
  for (const bad of ['', '{', '{"t":"search"}', Buffer.from('{"t":"cancel"}')]) {
    a.socket.send(bad)
    expect(await a.next()).toEqual({ t: 'error', code: 'bad_message' })
  }
  a.socket.send('x'.repeat(20_000))
  expect(await a.closed).toBe(1009)
  await pair(server)
})

it('limits message rate and drops a client that keeps flooding', async () => {
  const server = await start({ rateBurst: 5, ratePerSecond: 0 })
  const a = await connect(server)
  for (let i = 0; i < 5; i++) a.search()
  for (let i = 0; i < 5; i++) expect((await a.next()).t).toBe('searching')
  for (let i = 0; i < 5; i++) a.search()
  expect(await a.next()).toEqual({ t: 'error', code: 'rate_limited' })
  a.search()
  await a.closed
  await expect.poll(() => server.matchmaker.sizes().queued).toBe(0)
})

it('regains messages over time', async () => {
  const a = await connect(await start({ rateBurst: 1, ratePerSecond: 50 }))
  a.search()
  await a.next()
  a.search()
  expect(await a.next()).toEqual({ t: 'error', code: 'rate_limited' })
  await new Promise((resolve) => setTimeout(resolve, 60))
  a.search()
  expect((await a.next()).t).toBe('searching')
})

it('tells clients when the server is full', async () => {
  const server = await start({ maxConnections: 1 })
  const a = await connect(server)
  const b = await connect(server)
  expect(await b.next()).toEqual({ t: 'error', code: 'server_full' })
  expect(await b.closed).toBe(1013)
  a.search()
  expect((await a.next()).t).toBe('searching')
})

it('checks the origin when a list is set', async () => {
  const server = await start({ allowedOrigins: ['https://game.example'] })
  await connect(server, { origin: 'https://game.example' })
  await expect(connect(server, { origin: 'https://evil.example' })).rejects.toThrow('403')
  await expect(connect(server)).rejects.toThrow('403')
})

it('drops sockets that stop answering pings and keeps the rest', async () => {
  const server = await start({ heartbeatMs: 40 })
  const alive = await connect(server)
  const dead = await connect(server, { autoPong: false })
  await dead.closed
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(alive.socket.readyState).toBe(WebSocket.OPEN)
})

it('logs only counts', async () => {
  const lines: Record<string, unknown>[] = []
  const server = await start({ log: (entry) => lines.push(entry), statsIntervalMs: 20 })
  const { a, b, matchId } = await pair(server)
  a.send({ t: 'connection', matchId, ok: true })
  b.send({ t: 'connection', matchId, ok: true })
  await expect.poll(() => lines.at(-1)).toEqual({
    event: 'stats', searches: 2, pairs: 1, connectionsOk: 1, connectionsFailed: 0,
    clients: 2, queued: 0, invites: 0, matches: 0,
  })
})

it('closes clients and the port on stop', async () => {
  const server = await start()
  const a = await connect(server)
  await server.stop()
  expect(await a.closed).toBe(1001)
  await expect(fetch(`http://localhost:${server.port}/healthz`)).rejects.toThrow()
})
