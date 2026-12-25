import { createServer } from 'node:http'
import type { IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { LIMITS, PAGE_VERSION, parseClientMessage } from '@2p/protocol'
import type { Relay, ServerMessage } from '@2p/protocol'
import { WebSocket, WebSocketServer } from 'ws'
import { addressKey } from './address.ts'
import { countryFrom } from './near.ts'
import { Matchmaker } from './matchmaker.ts'

const defaults = {
  port: 8787,
  host: undefined as string | undefined,
  maxConnections: 5000,
  /** Empty allows any origin. */
  allowedOrigins: [] as string[],
  /** Believe the X-Real-IP header. Only safe behind a proxy that always sets it. Without this there
   *  are no limits per address. */
  trustProxy: false,
  /** Mobile carriers put many players behind one address. */
  maxPerAddress: 60,
  /** Messages a socket may send at once, and how many it regains per second. */
  rateBurst: 60,
  ratePerSecond: 20,
  heartbeatMs: 30_000,
  inviteTtlMs: 30 * 60_000,
  matchTimeoutMs: LIMITS.connectTimeoutMs + 5_000,
  statsIntervalMs: 60_000,
  playersMaxAgeMs: 5_000,
  shutdownGraceMs: 2_000,
  /** Makes a relay login for one player. Without it, pairs can only connect directly. */
  relay: undefined as (() => Relay) | undefined,
  log: (entry: Record<string, unknown>): void => console.log(JSON.stringify(entry)),
}

export type ServerOptions = Partial<typeof defaults>
export type RunningServer = Awaited<ReturnType<typeof startServer>>

/** A client that stops reading must not make the server buffer without limit. */
const MAX_BUFFERED_BYTES = 64 * 1024
/** Sockets accepted beyond the cap, only to be told `server_full`. */
const FULL_REPLY_SLOTS = 100

export async function startServer(options: ServerOptions = {}) {
  const config = { ...defaults, ...options }
  const matchmaker = new Matchmaker(config)
  const awaitingPong = new WeakSet<WebSocket>()

  let players = { body: '{}', at: -Infinity }
  /** Counted at most once every few seconds, however many people ask. */
  function playersNow(): string {
    const now = performance.now()
    if (now - players.at > config.playersMaxAgeMs) players = { body: JSON.stringify(matchmaker.players()), at: now }
    return players.body
  }

  const http = createServer({ headersTimeout: 10_000, requestTimeout: 10_000 }, (req, res) => {
    if (req.method === 'GET' && req.url === '/players') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(playersNow())
      return
    }
    const healthy = req.method === 'GET' && req.url === '/healthz'
    res.writeHead(healthy ? 200 : 404, { 'content-type': 'text/plain' }).end(healthy ? 'ok' : 'not found')
  })
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: LIMITS.serverMessage,
    // Browsers send small messages whole. Many tiny pieces cost far more memory than their size.
    maxFragments: 64,
    maxBufferedChunks: 256,
  })

  let warnedNoAddress = false
  function addressOf(req: IncomingMessage): string | undefined {
    if (!config.trustProxy) return undefined
    const key = addressKey(req.headers['x-real-ip'])
    if (key === undefined && !warnedNoAddress) {
      warnedNoAddress = true
      config.log({ event: 'warning', message: 'TRUST_PROXY is set but X-Real-IP is missing or invalid' })
    }
    return key
  }

  http.on('upgrade', (req, socket, head) => {
    const refuse = (status: string) => {
      // Without this a client that never closes its side would keep the socket open for good.
      socket.once('finish', () => socket.destroy())
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
    }
    socket.on('error', () => socket.destroy())
    if (req.url?.split('?')[0] !== '/ws') return refuse('404 Not Found')
    if (config.allowedOrigins.length && !config.allowedOrigins.includes(req.headers.origin ?? '')) {
      return refuse('403 Forbidden')
    }
    if (wss.clients.size >= config.maxConnections + FULL_REPLY_SLOTS) return refuse('503 Service Unavailable')
    const address = addressOf(req)
    if (address !== undefined && matchmaker.socketsFrom(address) >= config.maxPerAddress) {
      return refuse('429 Too Many Requests')
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      onConnection(ws, address, config.trustProxy ? countryFrom(req.headers['cf-ipcountry']) : undefined)
    })
  })

  function send(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState !== WebSocket.OPEN) return
    if (socket.bufferedAmount > MAX_BUFFERED_BYTES) return socket.terminate()
    socket.send(JSON.stringify(message))
  }

  function onConnection(socket: WebSocket, address: string | undefined, country: string | undefined): void {
    // ws closes the socket itself after an error such as an oversized message.
    socket.on('error', () => {})

    if (matchmaker.clientCount >= config.maxConnections) {
      send(socket, { t: 'error', code: 'server_full' })
      socket.close(1013)
      const timer = setTimeout(() => socket.terminate(), 1000)
      socket.on('close', () => clearTimeout(timer))
      return
    }

    const client = matchmaker.add((message) => send(socket, message), address, country)
    socket.on('close', () => matchmaker.remove(client))

    let tokens = config.rateBurst
    let refilledAt = performance.now()
    let warned = false

    /** Uses one token. False means the message must be ignored. */
    function allowed(): boolean {
      if (socket.readyState !== WebSocket.OPEN) return false
      const now = performance.now()
      tokens = Math.min(config.rateBurst, tokens + ((now - refilledAt) / 1000) * config.ratePerSecond) - 1
      refilledAt = now
      if (tokens < 0) {
        if (!warned) send(socket, { t: 'error', code: 'rate_limited' })
        warned = true
        // Ignored messages still cost a token, so a client that keeps flooding ends up here.
        if (tokens < -config.rateBurst) socket.terminate()
        return false
      }
      warned = false
      return true
    }

    socket.on('ping', allowed)
    socket.on('pong', () => {
      awaitingPong.delete(socket)
      allowed()
    })
    socket.on('message', (data, isBinary) => {
      if (!allowed()) return
      const message = isBinary ? null : parseClientMessage(data.toString())
      if (message?.t === 'search' && (message.page ?? 0) < PAGE_VERSION) {
        matchmaker.handle(client, { t: 'cancel' })
        // The first pages do not know the word, but do stop searching when a game is unknown.
        send(socket, { t: 'error', code: message.page === undefined ? 'unknown_game' : 'outdated' })
      } else if (message) matchmaker.handle(client, message)
      else send(socket, { t: 'error', code: 'bad_message' })
    })
  }

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    http.listen(config.port, config.host, () => resolve())
  })
  const { port } = http.address() as AddressInfo
  config.log({ event: 'listening', port })

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (awaitingPong.has(socket)) {
        socket.terminate()
        continue
      }
      awaitingPong.add(socket)
      socket.ping()
    }
  }, config.heartbeatMs)

  const logStats = () => config.log({ event: 'stats', ...matchmaker.stats, ...matchmaker.sizes() })
  const statsTimer = setInterval(() => {
    logStats()
    matchmaker.forgetOldAddresses()
  }, config.statsIntervalMs)

  async function shutdown(): Promise<void> {
    clearInterval(heartbeat)
    clearInterval(statsTimer)
    logStats()
    const closed = new Promise<void>((resolve) => http.close(() => resolve()))
    for (const socket of wss.clients) socket.close(1001)
    const force = setTimeout(() => {
      for (const socket of wss.clients) socket.terminate()
      http.closeAllConnections()
    }, config.shutdownGraceMs)
    await closed
    clearTimeout(force)
  }

  let stopping: Promise<void> | undefined
  return { port, matchmaker, stop: () => (stopping ??= shutdown()) }
}
