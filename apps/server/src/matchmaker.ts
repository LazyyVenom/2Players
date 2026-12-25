import { randomBytes, randomUUID } from 'node:crypto'
import { GAME_IDS } from '@2p/protocol'
import type { ClientMessage, MatchKind, Relay, ServerMessage, SignalData } from '@2p/protocol'
import { MemoryQueue } from './queue.ts'
import type { MatchQueue } from './queue.ts'

interface Invite {
  code: string
  gameId: string
  owner: Client
  timer: NodeJS.Timeout
}

interface Match {
  id: string
  host: Client
  guest: Client
  connected: Set<Client>
  /** Who has sent their offer or answer. */
  described: Set<Client>
  candidates: Map<Client, number>
  timer: NodeJS.Timeout
  invite: Invite | undefined
}

type State =
  | { kind: 'idle' }
  | { kind: 'queued'; gameId: string; timer: NodeJS.Timeout | undefined }
  | { kind: 'inviting'; invite: Invite }
  | { kind: 'matched'; match: Match }

interface Address {
  readonly key: string
  sockets: number
  /** Public matches in a row that did not connect. */
  failedInARow: number
  /** When its next search may enter the queue, if it is doubtful. */
  nextSearchAt: number
  lastFailureAt: number
}

export interface Client {
  readonly id: string
  readonly address: Address
  readonly send: (message: ServerMessage) => void
  /** Only used to find someone close by. */
  readonly country: string | undefined
  nickname: string
  /** What they are playing or looking for online. Stays set during a match, when the server hears nothing. */
  gameId: string | null
  state: State
  /** Place in line. Kept while a search continues after a failed pair. */
  order: number | null
  /** See QueueEntry. */
  failures: Map<string, number>
  /** The last opponent. Not paired again straight away: 'find another' means another. */
  lastOpponent: string | null
}

export interface MatchmakerOptions {
  inviteTtlMs: number
  /** After this a match that has not connected counts as failed. */
  matchTimeoutMs: number
  /** How long a new search avoids the last opponent. */
  avoidLastMs?: number
  relay?: (() => Relay) | undefined
}

const IDLE: State = { kind: 'idle' }
/** The web client sends one description and at most 30 candidates per match. */
const MAX_CANDIDATES = 50
const AVOID_LAST_MS = 20_000
const MAX_FAILURES_KEPT = 400
/** An address where this many public matches in a row failed is doubtful: its searches enter the
 *  queue one at a time. This limits how many players it can hold up, or collect addresses from. */
const DOUBTFUL_AFTER = 20
const DOUBTFUL_GAP_MS = 3_000
const DOUBTFUL_MAX_WAIT_MS = 60_000
/** A count of players this low is not given out. */
const HIDDEN_UP_TO = 3
const FORGET_ADDRESS_MS = 10 * 60_000

export class Matchmaker {
  readonly stats = { searches: 0, pairs: 0, connectionsOk: 0, connectionsFailed: 0 }
  private clients = new Map<string, Client>()
  private invites = new Map<string, Invite>()
  private addresses = new Map<string, Address>()
  private queue: MatchQueue
  private options: MatchmakerOptions
  private counter = 0

  constructor(options: MatchmakerOptions) {
    this.options = options
    this.queue = new MemoryQueue((hostId, guestId) => {
      const host = this.clients.get(hostId)
      const guest = this.clients.get(guestId)
      if (host?.state.kind === 'queued' && guest) this.startMatch(host, guest, 'public', host.state.gameId)
    })
  }

  /** Without an address key the client counts as the only one at its address. */
  add(send: Client['send'], addressKey?: string, country?: string): Client {
    const id = String(++this.counter)
    let address = addressKey === undefined ? undefined : this.addresses.get(addressKey)
    if (!address) {
      address = { key: addressKey ?? `client ${id}`, sockets: 0, failedInARow: 0, nextSearchAt: 0, lastFailureAt: 0 }
      if (addressKey !== undefined) this.addresses.set(addressKey, address)
    }
    address.sockets++
    const client: Client = { id, address, send, country, nickname: '', gameId: null, state: IDLE, order: null, failures: new Map(), lastOpponent: null }
    this.clients.set(id, client)
    return client
  }

  remove(client: Client): void {
    this.leave(client)
    if (this.clients.delete(client.id)) client.address.sockets--
    this.forgetIfUnused(client.address)
  }

  socketsFrom(addressKey: string): number {
    return this.addresses.get(addressKey)?.sockets ?? 0
  }

  /** Failures outlive the sockets, or reconnecting would clear them. Call this now and then. */
  forgetOldAddresses(): void {
    for (const address of this.addresses.values()) this.forgetIfUnused(address)
  }

  private forgetIfUnused(address: Address): void {
    if (address.sockets > 0) return
    const old = Date.now() - address.lastFailureAt > FORGET_ADDRESS_MS
    if (address.failedInARow === 0 || old) this.addresses.delete(address.key)
  }

  get clientCount(): number {
    return this.clients.size
  }

  /** What is currently held in memory. */
  sizes() {
    const sizes = { clients: this.clients.size, queued: 0, invites: this.invites.size, matches: 0 }
    for (const { state } of this.clients.values()) {
      if (state.kind === 'queued') sizes.queued++
      if (state.kind === 'matched') sizes.matches += 0.5
    }
    return sizes
  }

  /** People online in each game. Games with too few are left out, so an empty hall is never announced. */
  players(): Record<string, number> {
    const counts: Record<string, number> = {}
    for (const { gameId } of this.clients.values()) if (gameId) counts[gameId] = (counts[gameId] ?? 0) + 1
    return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > HIDDEN_UP_TO))
  }

  handle(client: Client, message: ClientMessage): void {
    switch (message.t) {
      case 'search':
        return this.search(client, message.gameId, message.nickname)
      case 'cancel':
        this.leave(client)
        this.endSearch(client)
        client.gameId = null
        return
      case 'invite:create':
        return this.createInvite(client, message.gameId, message.nickname)
      case 'invite:join':
        return this.joinInvite(client, message.code, message.nickname)
      case 'signal': {
        const match = this.matchOf(client, message.matchId)
        // Not answered with an error: candidates often arrive just after a match ends.
        if (match && this.maySignal(match, client, message.data)) this.opponent(match, client).send(message)
        return
      }
      case 'connection': {
        const match = this.matchOf(client, message.matchId)
        if (!match) return
        if (!message.ok) return this.endMatch(match, false)
        match.connected.add(client)
        if (match.connected.size === 2) this.endMatch(match, true)
      }
    }
  }

  private search(client: Client, gameId: string, nickname: string): void {
    if (!this.isKnownGame(client, gameId)) return
    client.nickname = nickname
    client.gameId = gameId
    if (client.state.kind === 'queued' && client.state.gameId === gameId) {
      client.send({ t: 'searching', gameId })
      return
    }
    this.leave(client)
    if (client.order === null) {
      client.order = ++this.counter
      this.stats.searches++
    }
    const { id, order, address, failures, country } = client
    const doubtful = address.failedInARow >= DOUBTFUL_AFTER
    const entry = { id, gameId, order, address: address.key, doubtful, failures, country, reach: failures.size ? 2 : 0 } as const // a second try has waited enough
    const enter = () => {
      const avoid = client.lastOpponent
      if (avoid === null || !this.clients.has(avoid)) return this.queue.add(entry)
      const state = client.state as Extract<State, { kind: 'queued' }>
      state.timer = setTimeout(() => {
        client.lastOpponent = null
        this.queue.remove(id, gameId)
        this.queue.add({ ...entry, reach: 2 })
      }, this.options.avoidLastMs ?? AVOID_LAST_MS)
      this.queue.add({ ...entry, failures: new Map(failures).set(avoid, 1) })
    }
    const wait = doubtful ? this.waitForTurn(address) : 0
    client.state = { kind: 'queued', gameId, timer: wait > 0 ? setTimeout(enter, wait) : undefined }
    client.send({ t: 'searching', gameId })
    if (wait === 0) enter()
  }

  private waitForTurn(address: Address): number {
    const now = Date.now()
    const wait = Math.min(Math.max(0, address.nextSearchAt - now), DOUBTFUL_MAX_WAIT_MS)
    address.nextSearchAt = now + wait + DOUBTFUL_GAP_MS
    return wait
  }

  /** One description per side, of the right type, and a limited number of candidates. */
  private maySignal(match: Match, client: Client, data: SignalData): boolean {
    if (data.type === 'candidate') {
      const sent = match.candidates.get(client) ?? 0
      match.candidates.set(client, sent + 1)
      return sent < MAX_CANDIDATES
    }
    if (data.type !== (client === match.host ? 'offer' : 'answer') || match.described.has(client)) return false
    match.described.add(client)
    return true
  }

  private createInvite(client: Client, gameId: string, nickname: string): void {
    if (!this.isKnownGame(client, gameId)) return
    this.leave(client)
    client.nickname = nickname
    client.gameId = gameId
    client.order = null
    const code = randomBytes(16).toString('base64url')
    const timer = setTimeout(() => {
      this.deleteInvite(invite)
      if (client.state.kind === 'inviting') client.state = IDLE
    }, this.options.inviteTtlMs)
    const invite: Invite = { code, gameId, owner: client, timer }
    this.invites.set(code, invite)
    client.state = { kind: 'inviting', invite }
    client.send({ t: 'invite:created', code, gameId })
  }

  private joinInvite(client: Client, code: string, nickname: string): void {
    const invite = this.invites.get(code)
    if (!invite || invite.owner === client || invite.owner.state.kind !== 'inviting') {
      client.send({ t: 'error', code: 'invite_not_found' })
      return
    }
    this.leave(client)
    client.nickname = nickname
    client.gameId = invite.gameId
    client.order = null
    this.startMatch(invite.owner, client, 'invite', invite.gameId, invite)
  }

  private isKnownGame(client: Client, gameId: string): boolean {
    if ((GAME_IDS as readonly string[]).includes(gameId)) return true
    client.send({ t: 'error', code: 'unknown_game' })
    return false
  }

  private startMatch(host: Client, guest: Client, kind: MatchKind, gameId: string, invite?: Invite): void {
    const timer = setTimeout(() => this.endMatch(match, false), this.options.matchTimeoutMs)
    const match: Match = {
      id: randomUUID(), host, guest, timer, invite,
      connected: new Set(), described: new Set(), candidates: new Map(),
    }
    for (const { state } of [host, guest]) if (state.kind === 'queued') clearTimeout(state.timer)
    host.state = guest.state = { kind: 'matched', match }
    this.stats.pairs++
    const common = { t: 'matched', matchId: match.id, kind, gameId } as const
    const { relay } = this.options
    host.send({ ...common, role: 'host', opponent: guest.nickname, ...(relay && { relay: relay() }) })
    guest.send({ ...common, role: 'guest', opponent: host.nickname, ...(relay && { relay: relay() }) })
  }

  private endMatch(match: Match, ok: boolean): void {
    const { host, guest, invite } = match
    clearTimeout(match.timer)
    host.state = guest.state = IDLE
    if (ok) {
      this.stats.connectionsOk++
      this.endSearch(host)
      this.endSearch(guest)
      host.lastOpponent = guest.id
      guest.lastOpponent = host.id
      if (invite) this.deleteInvite(invite)
      else this.countResult(match, true)
      return
    }
    this.stats.connectionsFailed++
    this.addFailure(host, guest)
    this.addFailure(guest, host)
    if (!invite) this.countResult(match, false)
    // Reopen the invite so the friend can retry with the same link.
    if (invite && this.invites.has(invite.code)) host.state = { kind: 'inviting', invite }
  }

  private addFailure(client: Client, other: Client): void {
    const { failures } = client
    for (const key of [other.id, other.address.key]) failures.set(key, (failures.get(key) ?? 0) + 1)
    for (const oldest of failures.keys()) {
      if (failures.size <= MAX_FAILURES_KEPT) break
      failures.delete(oldest)
    }
  }

  /** Matches within one address say nothing about it: one person can hold both ends. */
  private countResult({ host, guest }: Match, ok: boolean): void {
    if (host.address === guest.address) return
    for (const { address } of [host, guest]) {
      address.failedInARow = ok ? 0 : address.failedInARow + 1
      if (!ok) address.lastFailureAt = Date.now()
    }
  }

  /** Takes the client out of whatever queue, invite or match it is in. */
  private leave(client: Client): void {
    const { state } = client
    client.state = IDLE
    if (state.kind === 'queued') {
      clearTimeout(state.timer)
      this.queue.remove(client.id, state.gameId)
    }
    if (state.kind === 'inviting') this.deleteInvite(state.invite)
    if (state.kind === 'matched') {
      const { match } = state
      if (match.invite?.owner === client) this.deleteInvite(match.invite)
      this.endMatch(match, false)
      this.opponent(match, client).send({ t: 'peer:left', matchId: match.id })
    }
  }

  private endSearch(client: Client): void {
    client.order = null
    client.failures.clear()
  }

  private deleteInvite(invite: Invite): void {
    clearTimeout(invite.timer)
    this.invites.delete(invite.code)
  }

  private matchOf(client: Client, matchId: string): Match | null {
    return client.state.kind === 'matched' && client.state.match.id === matchId ? client.state.match : null
  }

  private opponent(match: Match, client: Client): Client {
    return match.host === client ? match.guest : match.host
  }
}
