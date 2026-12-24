import { distance } from './near.ts'
import type { Reach } from './near.ts'

export interface QueueEntry {
  id: string
  gameId: string
  /** Lower means searching for longer. */
  order: number
  /** Where this player connects from. */
  address: string
  /** Paired only when nobody else is available. */
  doubtful: boolean
  /** Failed connections in this search, counted by the other player's id and by their address. */
  failures: ReadonlyMap<string, number>
  country?: string | undefined
  /** How far away an opponent may be. It grows while the player waits. */
  reach?: Reach
}

/** Closer opponents mean a smoother match, so look nearby first, but not for long. */
const WIDEN_AFTER_MS = 3_000

/** Behind the same address are often many players, so one failure does not rule them all out. */
const MAX_FAILURES_PER_ADDRESS = 3

function rulesOut(entry: QueueEntry, other: QueueEntry): boolean {
  return entry.failures.has(other.id) || (entry.failures.get(other.address) ?? 0) >= MAX_FAILURES_PER_ADDRESS
}

function isBetter(a: QueueEntry, b: QueueEntry, seeker: QueueEntry): boolean {
  if (a.doubtful !== b.doubtful) return b.doubtful
  const closer = distance(a.country, seeker.country) - distance(b.country, seeker.country)
  return closer === 0 ? a.order < b.order : closer < 0
}

/** One of the two having waited long enough is enough. */
function tooFar(a: QueueEntry, b: QueueEntry): boolean {
  return distance(a.country, b.country) > Math.max(a.reach ?? 0, b.reach ?? 0)
}

/** Pairs are reported through a callback, so a shared store such as Redis can report them later. */
export type OnPair = (longestWaitingId: string, otherId: string) => void

export interface MatchQueue {
  add(entry: QueueEntry): void
  remove(id: string, gameId: string): void
}

export class MemoryQueue implements MatchQueue {
  private games = new Map<string, Map<string, QueueEntry>>()
  private widening = new Map<string, NodeJS.Timeout>()
  private onPair: OnPair

  constructor(onPair: OnPair) {
    this.onPair = onPair
  }

  /** Everyone already waiting is ruled out or still too far for everyone else waiting, or they would
   *  have been paired, so the queues stay short and only the new entry can form a pair. */
  add(entry: QueueEntry): void {
    let waiting = this.games.get(entry.gameId)
    if (!waiting) this.games.set(entry.gameId, (waiting = new Map()))

    let partner: QueueEntry | undefined
    for (const other of waiting.values()) {
      if (rulesOut(entry, other) || rulesOut(other, entry) || tooFar(entry, other)) continue
      if (!partner || isBetter(other, partner, entry)) partner = other
    }
    if (!partner) {
      waiting.set(entry.id, entry)
      this.widenLater(entry)
      return
    }
    this.remove(partner.id, entry.gameId)
    if (partner.order < entry.order) this.onPair(partner.id, entry.id)
    else this.onPair(entry.id, partner.id)
  }

  remove(id: string, gameId: string): void {
    this.games.get(gameId)?.delete(id)
    clearTimeout(this.widening.get(id))
    this.widening.delete(id)
  }

  private widenLater(entry: QueueEntry): void {
    const reach = entry.reach ?? 0
    if (reach === 2 || entry.country === undefined) return
    const timer = setTimeout(() => {
      this.remove(entry.id, entry.gameId)
      this.add({ ...entry, reach: reach === 0 ? 1 : 2 })
    }, WIDEN_AFTER_MS)
    this.widening.set(entry.id, timer)
  }
}
