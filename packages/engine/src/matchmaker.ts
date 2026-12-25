import { PAGE_VERSION, parseServerMessage, type ClientMessage, type MatchKind, type ServerErrorCode, type ServerMessage } from '@2p/protocol'
import { Listeners } from './listeners.ts'
import { connect as rtcConnect, type Connect, type ConnectOptions, type Connection } from './rtc.ts'
import type { Peer } from './session.ts'
import type { Side } from './types.ts'

export interface Matchmaker {
  search(gameId: string, nickname: string): void
  createInvite(gameId: string, nickname: string): void
  joinInvite(code: string, nickname: string): void
  cancel(): void
  on(fn: (e: MatchmakerEvent) => void): () => void
  destroy(): void
}

export type MatchmakerEvent =
  | { type: 'searching' }
  | { type: 'invite'; code: string }
  | { type: 'found'; peer: Peer; side: Side; seed: number; opponent: string; gameId: string; kind: MatchKind }
  | { type: 'connect-failed'; kind: MatchKind }
  | { type: 'offline' }
  | { type: 'error'; code: ServerErrorCode }

type Want = Extract<ClientMessage, { t: 'search' | 'invite:create' | 'invite:join' }>

const RETRY_MIN_MS = 500
const RETRY_MAX_MS = 15_000

export function createMatchmaker(
  o: { url: string; iceServers: RTCIceServer[] }, connect: Connect = rtcConnect,
): Matchmaker {
  const events = new Listeners<MatchmakerEvent>()
  /** What the player is waiting for; sent again after a reconnect. */
  let want: Want | null = null
  let accepted = false
  let socket: WebSocket | null = null
  let pairing: { matchId: string; connection: Connection } | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let offline = false
  let destroyed = false

  const send = (msg: ClientMessage) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg)) }

  const retryLater = (fn: () => void) => {
    clearTimeout(retry)
    const delay = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** failures++)
    retry = setTimeout(fn, delay * (0.5 + Math.random() / 2)) // spread out, so a restarted server is not stampeded
  }

  const request = () => {
    clearTimeout(retry)
    if (!want || destroyed) return
    accepted = false
    if (!socket) openSocket()
    else send(want) // if still connecting, onopen sends it
  }

  const openSocket = () => {
    const ws = socket = new WebSocket(o.url)
    ws.onopen = request
    ws.onmessage = (e) => {
      if (ws !== socket) return
      const msg = parseServerMessage(e.data)
      if (msg) receive(msg)
    }
    ws.onclose = () => {
      if (ws !== socket) return
      socket = null
      dropPairing()
      if (!want) return // reconnects when next needed
      retryLater(request)
      if (!offline) {
        offline = true
        events.emit({ type: 'offline' })
      }
    }
  }

  const dropPairing = () => {
    pairing?.connection.abort()
    pairing = null
  }

  const stop = () => {
    clearTimeout(retry)
    if (pairing) send({ t: 'connection', matchId: pairing.matchId, ok: false })
    dropPairing()
    if (want) send({ t: 'cancel' })
    want = null
  }

  const begin = (next: Want) => {
    if (destroyed) return
    stop()
    failures = 0
    want = next
    request()
  }

  const pairFailed = (kind: MatchKind) => {
    if (pairing) send({ t: 'connection', matchId: pairing.matchId, ok: false })
    dropPairing()
    if (want?.t === 'search') request()
    else if (want?.t === 'invite:join') want = null
    // The server reopens a failed invite, so its creator keeps waiting on the same code.
    events.emit({ type: 'connect-failed', kind })
  }

  const receive = (msg: ServerMessage) => {
    if (msg.t !== 'error') {
      offline = false
      failures = 0
    }
    switch (msg.t) {
      case 'searching':
        if (want?.t !== 'search') return
        accepted = true
        return events.emit({ type: 'searching' })
      case 'invite:created':
        if (want?.t !== 'invite:create') return
        accepted = true
        return events.emit({ type: 'invite', code: msg.code })
      case 'matched':
        return pair(msg)
      case 'signal':
        if (msg.matchId === pairing?.matchId) pairing.connection.signal(msg.data)
        return
      case 'peer:left':
        if (msg.matchId === pairing?.matchId) pairFailed(want?.t === 'search' ? 'public' : 'invite')
        return
      case 'error':
        if (want && !accepted) {
          if (msg.code === 'rate_limited' || msg.code === 'server_full') retryLater(request)
          else want = null
        }
        return events.emit({ type: 'error', code: msg.code })
    }
  }

  const pair = (m: Extract<ServerMessage, { t: 'matched' }>) => {
    dropPairing()
    if (!want) return send({ t: 'connection', matchId: m.matchId, ok: false }) // cancelled while this was on its way
    accepted = true
    const { matchId, kind, gameId, opponent } = m
    // Set first: connect may fail before it returns.
    pairing = { matchId, connection: { signal() {}, abort() {} } }
    const options: ConnectOptions = {
      role: m.role,
      iceServers: m.relay ? [...o.iceServers, m.relay] : o.iceServers,
      sendSignal: (data) => send({ t: 'signal', matchId, data }),
      onOpen(peer, seed) {
        send({ t: 'connection', matchId, ok: true })
        pairing = want = null
        events.emit({ type: 'found', peer, side: m.role === 'host' ? 0 : 1, seed, opponent, gameId, kind })
      },
      onFail: () => pairFailed(kind),
    }
    try {
      pairing.connection = connect(options)
    } catch { // WebRTC is blocked or missing
      pairFailed(kind)
    }
  }

  return {
    search: (gameId, nickname) => begin({ t: 'search', gameId, nickname, page: PAGE_VERSION }),
    createInvite: (gameId, nickname) => begin({ t: 'invite:create', gameId, nickname }),
    joinInvite: (code, nickname) => begin({ t: 'invite:join', code, nickname }),
    cancel: stop,
    on: (fn) => events.add(fn),
    destroy() {
      stop()
      destroyed = true
      events.clear()
      const ws = socket
      socket = null
      ws?.close()
    },
  }
}
