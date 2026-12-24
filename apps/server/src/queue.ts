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
}

/** Behind the same address are often many players, so one failure does not rule them all out. */
const MAX_FAILURES_PER_ADDRESS = 3

function rulesOut(entry: QueueEntry, other: QueueEntry): boolean {
  return entry.failures.has(other.id) || (entry.failures.get(other.address) ?? 0) >= MAX_FAILURES_PER_ADDRESS
}

function isBetter(a: QueueEntry, b: QueueEntry): boolean {
  return a.doubtful === b.doubtful ? a.order < b.order : b.doubtful
}

/** Pairs are reported through a callback, so a shared store such as Redis can report them later. */
export type OnPair = (longestWaitingId: string, otherId: string) => void

export interface MatchQueue {
  add(entry: QueueEntry): void
  remove(id: string, gameId: string): void
}

export class MemoryQueue implements MatchQueue {
  private games = new Map<string, Map<string, QueueEntry>>()
  private onPair: OnPair

  constructor(onPair: OnPair) {
    this.onPair = onPair
  }

  /** Everyone already waiting is ruled out for everyone else waiting, or they would have been
   *  paired, so the queues stay short and only the new entry can form a pair. */
  add(entry: QueueEntry): void {
    let waiting = this.games.get(entry.gameId)
    if (!waiting) this.games.set(entry.gameId, (waiting = new Map()))

    let partner: QueueEntry | undefined
    for (const other of waiting.values()) {
      if (rulesOut(entry, other) || rulesOut(other, entry)) continue
      if (!partner || isBetter(other, partner)) partner = other
    }
    if (!partner) {
      waiting.set(entry.id, entry)
      return
    }
    waiting.delete(partner.id)
    if (partner.order < entry.order) this.onPair(partner.id, entry.id)
    else this.onPair(entry.id, partner.id)
  }

  remove(id: string, gameId: string): void {
    this.games.get(gameId)?.delete(id)
  }
}
