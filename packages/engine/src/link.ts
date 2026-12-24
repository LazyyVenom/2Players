import { LIMITS } from '@2p/protocol'
import { filterChat } from './filter.ts'
import { Listeners } from './listeners.ts'
import type { ChatLine, Peer, PeerStatus } from './session.ts'
import { MAX_CHARACTERS } from './types.ts'
import { readPacket, type Packet } from './wire.ts'

/** The two data channels, reduced to what the logic needs so tests can fake them. */
export interface Transport {
  /** Unordered, no retransmits. */
  sendState(data: ArrayBuffer): void
  /** Ordered and reliable. */
  sendEvent(data: string | ArrayBuffer): void
  close(): void
}

type Final = Extract<Packet, { type: 'final' }>

const MAX_EVENT_CHARS = 2048
const CHAT_PER_SECOND = 1
const CHAT_BURST = 5
/** Higher than the sender's burst: the network can bunch up messages that were sent within the limit. */
const CHAT_BURST_IN = 10
const CHAT_BACKLOG = 20

class RateLimit {
  private tokens: number
  private at = performance.now()
  private burst: number
  constructor(burst: number) { this.burst = this.tokens = burst }
  take(): boolean {
    const now = performance.now()
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * CHAT_PER_SECOND)
    this.at = now
    if (this.tokens < 1) return false
    this.tokens--
    return true
  }
}

/** Real scripts and emoji stay well under this; longer stacks of accents spill over the lines around them. */
const limitMarks = (text: string) => text.replace(/([\p{M}\u200c\u200d]{4})[\p{M}\u200c\u200d]+/gu, '$1')

/** One line, no control, invisible or text-direction characters or tall accent stacks, within the length limit. */
export function cleanChat(text: string): string {
  const visible = text.slice(0, LIMITS.chat * 2)
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
    // Joiners stay for Hindi, Persian and emoji; tag characters stay for the flags of England, Scotland and Wales.
    .replace(/(?![\u200c\u200d\u{e0020}-\u{e007f}])\p{Cf}/gu, '')
  return limitMarks(visible)
    .trim().slice(0, LIMITS.chat)
    .replace(/[\ud800-\udbff]$/, '') // half an emoji left by the cut
}

/** An open connection. Created only once both channels are open, so it starts as 'open'. */
export class PeerLink implements Peer {
  status: PeerStatus = 'open'
  /** Which match on this connection we are in. Both sides count agreed rematches, so they stay equal. */
  epoch = 0
  /** Last input sequence number used in this epoch. */
  inputSeq = 0
  /** The result, kept in case it arrives before the session that needs it exists. */
  final: Final | null = null
  peerHidden = false

  private packets = new Listeners<Packet>()
  private statusFns = new Listeners<PeerStatus>()
  private chatFns = new Listeners<ChatLine>()
  private rematchFns = new Listeners<'offered-by-them' | 'agreed'>()
  private characterFns = new Listeners<number>()
  private theirCharacter: number | null = null
  private backlog: ChatLine[] = []
  private nextChatId = 1
  private chatOut = new RateLimit(CHAT_BURST)
  private chatIn = new RateLimit(CHAT_BURST_IN)
  private iOffered = false
  private theyOffered = false
  private transport: Transport

  constructor(transport: Transport) { this.transport = transport }

  onStatus(fn: (s: PeerStatus) => void) { return this.statusFns.add(fn) }

  /** Packets of the current epoch only. */
  onPacket(fn: (p: Packet) => void) { return this.packets.add(fn) }

  /** Also reports our own lines. Lines received before anyone listens are delivered to the first listener. */
  onChat(fn: (line: ChatLine) => void) {
    const off = this.chatFns.add(fn)
    for (const line of this.backlog.splice(0)) fn(line)
    return off
  }

  /** An offer that is already waiting is reported straight away. */
  onRematch(fn: (state: 'offered-by-them' | 'agreed') => void) {
    const off = this.rematchFns.add(fn)
    if (this.theyOffered) fn('offered-by-them')
    return off
  }

  sendChat(text: string): boolean {
    const clean = cleanChat(text)
    if (this.status !== 'open' || !clean || !this.chatOut.take()) return false
    if (!this.sendJson({ t: 'chat', text: clean })) return false
    this.addChat('me', clean)
    return true
  }

  offerRematch() {
    if (this.status !== 'open' || this.iOffered) return
    if (!this.sendJson({ t: 'rematch', epoch: this.epoch })) return
    this.iOffered = true
    this.agreeIfBoth()
  }

  sendCharacter(index: number) { this.sendJson({ t: 'character', index }) }

  onCharacter(fn: (index: number) => void) {
    const off = this.characterFns.add(fn)
    if (this.theirCharacter !== null) fn(this.theirCharacter)
    return off
  }

  setHidden(hidden: boolean) { this.sendJson({ t: 'hidden', hidden }) }

  sendState(data: ArrayBuffer) {
    if (this.status !== 'open') return
    try { this.transport.sendState(data) } catch { /* the channel is closing; its close event follows */ }
  }

  sendEvent(data: string | ArrayBuffer): boolean {
    if (this.status !== 'open') return false
    try { this.transport.sendEvent(data) } catch { return false }
    return true
  }

  close() {
    if (this.status !== 'open') return
    this.sendJson({ t: 'bye' })
    this.status = 'closed'
    this.transport.close()
    this.statusFns.emit('closed')
  }

  receiveState(data: unknown) {
    if (this.status !== 'open') return
    const p = readPacket(data)
    if (p && p.type !== 'final' && p.epoch === this.epoch) this.packets.emit(p)
  }

  receiveEvent(data: unknown) {
    if (this.status !== 'open') return
    if (typeof data !== 'string') {
      const p = readPacket(data)
      if (p?.type !== 'final' || p.epoch !== this.epoch || this.final) return
      this.final = p
      this.packets.emit(p)
      return
    }
    if (data.length > MAX_EVENT_CHARS) return
    let msg: any
    try { msg = JSON.parse(data) } catch { return }
    switch (msg?.t) {
      case 'chat': {
        if (typeof msg.text !== 'string' || !this.chatIn.take()) break // before the filter, which is the costly part
        const text = filterChat(cleanChat(msg.text))
        if (text) this.addChat('them', text)
        break
      }
      case 'rematch':
        if (msg.epoch !== this.epoch || this.theyOffered) break
        this.theyOffered = true
        if (!this.agreeIfBoth()) this.rematchFns.emit('offered-by-them')
        break
      case 'character':
        // Once per connection: it cannot change between rematches.
        if (this.theirCharacter !== null || !Number.isInteger(msg.index) || msg.index < 0 || msg.index >= MAX_CHARACTERS) break
        this.theirCharacter = msg.index as number
        this.characterFns.emit(msg.index)
        break
      case 'hidden':
        this.peerHidden = msg.hidden === true
        break
      case 'bye':
        this.close()
    }
  }

  private sendJson(msg: object) { return this.sendEvent(JSON.stringify(msg)) }

  private addChat(from: ChatLine['from'], text: string) {
    const line = { id: this.nextChatId++, from, text }
    if (this.chatFns.size) this.chatFns.emit(line)
    else if (this.backlog.push(line) > CHAT_BACKLOG) this.backlog.shift()
  }

  private agreeIfBoth(): boolean {
    if (!this.iOffered || !this.theyOffered) return false
    this.iOffered = this.theyOffered = false
    this.epoch++
    this.inputSeq = 0
    this.final = null
    this.rematchFns.emit('agreed')
    return true
  }
}
