import { LIMITS, type Role, type SignalData } from '@2p/protocol'
import { PeerLink } from './link.ts'

export interface ConnectOptions {
  role: Role
  iceServers: RTCIceServer[]
  sendSignal(data: SignalData): void
  onOpen(link: PeerLink, seed: number): void
  onFail(): void
}
export interface Connection {
  signal(data: SignalData): void
  /** Gives up without calling onFail. No effect once open. */
  abort(): void
}
export type Connect = (o: ConnectOptions) => Connection

/** Raise this when the messages between browsers change. Pages of different versions then never hear
 *  each other, so an old tab fails to connect instead of playing a broken match. */
const PEER_VERSION = 1
const MAX_BUFFERED = 65_536
/** Lets the goodbye message leave before the connection is torn down. */
const CLOSE_DELAY_MS = 300
const MAX_EARLY = 32
/** The server allows a burst of 60 messages; a normal browser produces well under this. */
const MAX_CANDIDATES = 30
/** Bytes. The largest honest message is a chat line of about 1 KB. */
const MAX_MESSAGE = 16_384
/** An honest peer sends about 60 messages a second. The burst covers everything held back by a long stall. */
const MESSAGES_PER_SECOND = 400
const MESSAGE_BURST = 3000

/** Connects one pair. The host's first reliable message carries the seed; the guest waits for it. */
export const connect: Connect = (o) => {
  const pc = new RTCPeerConnection({ iceServers: o.iceServers })
  const state = pc.createDataChannel('state', { negotiated: true, id: PEER_VERSION * 2, ordered: false, maxRetransmits: 0 })
  const events = pc.createDataChannel('events', { negotiated: true, id: PEER_VERSION * 2 + 1 })
  state.binaryType = events.binaryType = 'arraybuffer'

  let link: PeerLink | null = null
  let finished = false
  let seed: number | null = o.role === 'host' ? crypto.getRandomValues(new Uint32Array(1))[0]! : null
  let early: unknown[] = []
  let sentCandidates = 0
  let receivedCandidates = 0
  let allowance = MESSAGE_BURST
  let refilledAt = performance.now()
  let candidates: RTCIceCandidateInit[] = []
  let work: Promise<unknown> = Promise.resolve()

  const visibility = () => link?.setHidden(document.hidden)
  const dispose = () => {
    if (finished) return false
    finished = true
    clearTimeout(timeout)
    window.removeEventListener('pagehide', leave)
    document.removeEventListener('visibilitychange', visibility)
    return true
  }
  const abort = () => { if (!link && dispose()) pc.close() }
  const fail = () => {
    if (link) return link.close()
    if (finished) return
    abort()
    o.onFail()
  }
  const leave = () => {
    link?.close()
    abort()
    pc.close() // the page is going away; no time for a delayed close
  }
  const timeout = setTimeout(fail, LIMITS.connectTimeoutMs)
  window.addEventListener('pagehide', leave)
  document.addEventListener('visibilitychange', visibility)

  const openIfReady = () => {
    if (link || finished || state.readyState !== 'open' || events.readyState !== 'open') return
    if (o.role === 'host') events.send(JSON.stringify({ t: 'hello', seed }))
    if (seed === null) return
    clearTimeout(timeout)
    link = new PeerLink({
      sendState(data) { if (state.bufferedAmount < MAX_BUFFERED) state.send(data) },
      sendEvent(data) { typeof data === 'string' ? events.send(data) : events.send(data) },
      close() {
        dispose()
        state.close()
        events.close()
        setTimeout(() => pc.close(), CLOSE_DELAY_MS)
      },
    })
    if (document.hidden) link.setHidden(true)
    o.onOpen(link, seed)
    for (const data of early) link.receiveEvent(data)
    early = []
  }

  state.onopen = events.onopen = openIfReady
  state.onclose = events.onclose = fail
  /** Hangs up on a peer that floods us or sends something no honest client would. */
  const acceptable = (data: string | ArrayBuffer) => {
    const now = performance.now()
    allowance = Math.min(MESSAGE_BURST, allowance + ((now - refilledAt) / 1000) * MESSAGES_PER_SECOND) - 1
    refilledAt = now
    if (allowance >= 0 && (typeof data === 'string' ? data.length : data.byteLength) <= MAX_MESSAGE) return true
    fail()
    pc.close() // at once: the usual goodbye would leave the flood running
    return false
  }
  state.onmessage = (e) => { if (acceptable(e.data)) link?.receiveState(e.data) }
  events.onmessage = (e) => {
    if (!acceptable(e.data)) return
    if (link) return link.receiveEvent(e.data)
    if (seed !== null) {
      if (early.length < MAX_EARLY) early.push(e.data)
      return
    }
    seed = readHello(e.data)
    if (seed === null) return fail()
    openIfReady()
  }
  pc.ondatachannel = () => { fail(); pc.close() } // both channels are agreed beforehand; nobody honest opens more
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') fail() }
  pc.onicecandidate = ({ candidate: c }) => {
    if (finished || !c?.candidate || sentCandidates++ >= MAX_CANDIDATES) return
    o.sendSignal({ type: 'candidate', candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex })
  }

  const describe = async () => {
    await pc.setLocalDescription()
    const d = pc.localDescription
    if (d && (d.type === 'offer' || d.type === 'answer')) o.sendSignal({ type: d.type, sdp: d.sdp })
  }
  const addCandidate = (c: RTCIceCandidateInit) => pc.addIceCandidate(c).catch(() => {}) // one bad candidate is not fatal
  const handle = async (data: SignalData) => {
    if (finished) return
    if (data.type === 'candidate') {
      if (receivedCandidates++ >= MAX_CANDIDATES) return
      if (pc.remoteDescription) await addCandidate(data)
      else candidates.push(data)
      return
    }
    if (data.type !== (o.role === 'host' ? 'answer' : 'offer') || pc.remoteDescription) return
    if (!dataOnly(data.sdp)) return fail()
    await pc.setRemoteDescription(data)
    for (const c of candidates) await addCandidate(c)
    candidates = []
    if (data.type === 'offer') await describe()
  }
  /** One at a time and in order, because every step is async. */
  const queue = (job: () => Promise<unknown>) => { work = work.then(job).catch(() => { if (!finished) fail() }) }

  if (o.role === 'host') queue(describe)
  return { signal: (data) => queue(() => handle(data)), abort }
}

/** No audio or video: the browser would start receiving and decoding it. */
const dataOnly = (sdp: string) => {
  const media = sdp.match(/^m=\w+/gm)
  return media?.length === 1 && media[0] === 'm=application'
}

function readHello(data: unknown): number | null {
  if (typeof data !== 'string' || data.length > 100) return null
  try {
    const msg = JSON.parse(data)
    return msg?.t === 'hello' && Number.isInteger(msg.seed) && msg.seed >= 0 && msg.seed <= 0xffffffff ? msg.seed : null
  } catch { return null }
}
