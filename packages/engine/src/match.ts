/** Match logic without any browser API: against the bot, as online host, and as online guest. */
import { buttonMask } from './controls.ts'
import type { PeerLink } from './link.ts'
import type { MatchView } from './session.ts'
import { BUTTON_MASK, Button, CHARACTER_SHIFT, SNAPSHOT_HZ, STEP_HZ, packDrag, readDrag, type GameModule, type Input, type Point, type Result } from './types.ts'
import { MAX_COMING, writeFinal, writeInputs, writeSnapshot, type Packet } from './wire.ts'

export interface Match<S> {
  /** Draw a blend of these two. They are the same object while nothing moves. */
  prev: S
  curr: S
  /** Where score, clock and banner come from. */
  readonly hudState: S
  readonly result: Result
  readonly paused: MatchView['paused']
  start(): void
  /** Called 60 times a second while the page is visible. */
  tick(input: Input): void
  /** Called a few times a second even when the page is hidden. */
  check(): void
  destroy(): void
  togglePause?(): void
  skip?(): void
}

/** One step into the countdown, so the chosen characters are there from the first picture. */
function begin<S>(game: GameModule<S, any>, seed: number, looks: readonly [Input, Input]): S {
  const state = game.createState(seed)
  if (looks[0] || looks[1]) game.step(state, looks)
  return state
}

/** Two steps played as one: every press counts, and a drag ends where the later one was going. */
const merge = (earlier: Input, later: Input): Input => (earlier & 0xff) | later

const LOOK_MASK = ~BUTTON_MASK & 0xff

/** Any character but the player's own. */
function botLook(count: number, seed: number, mine: Input): Input {
  if (count < 2) return 0
  const pick = (seed >>> 0) % (count - 1)
  return (pick >= mine >> CHARACTER_SHIFT ? pick + 1 : pick) << CHARACTER_SHIFT
}

export class AiMatch<S> implements Match<S> {
  prev: S
  curr: S
  result: Result = null
  paused: MatchView['paused'] = null
  private game: GameModule<S, any>
  private bot: ReturnType<GameModule<S>['createBot']>
  private inputs: [Input, Input] = [0, 0]
  private botLook: Input

  constructor(game: GameModule<S, any>, seed: number, look: Input = 0) {
    this.game = game
    this.botLook = botLook(game.meta.characters?.length ?? 0, seed, look)
    this.prev = this.curr = begin(game, seed, [look, this.botLook])
    this.bot = game.createBot(seed)
  }
  get hudState() { return this.curr }
  start() {}
  check() {}
  destroy() {}
  togglePause() { this.paused = this.paused || this.result ? null : 'self' }
  skip() { if (!this.paused && !this.result) this.game.skip?.(this.curr) }
  tick(input: Input) {
    if (this.result || this.paused) {
      this.prev = this.curr
      return
    }
    this.prev = this.game.clone(this.curr)
    this.inputs[0] = input
    this.inputs[1] = (this.bot(this.curr, 1) & ~LOOK_MASK) | this.botLook
    this.game.step(this.curr, this.inputs)
    this.result = this.game.result(this.curr)
  }
}

export const AWAY_AFTER_MS = 1000
export const CLOSE_AFTER_MS = 10_000
/** Pauses in one match may add up to this, so nobody can hold a match by going away again and again. */
export const MAX_AWAY_MS = 60_000
const SUSPENDED_MS = 2000

abstract class OnlineMatch<S> implements Match<S> {
  prev: S
  curr: S
  abstract readonly hudState: S
  result: Result = null
  paused: MatchView['paused'] = null
  protected game: GameModule<S, any>
  protected link: PeerLink
  protected epoch: number
  protected mask: number
  private heardAt = 0
  private checkedAt = 0
  private awaySince: number | null = null
  private awayTotal = 0
  private unsubscribe: () => void

  constructor(game: GameModule<S, any>, link: PeerLink, seed: number, looks: readonly [Input, Input]) {
    this.game = game
    this.link = link
    this.epoch = link.epoch
    // The game range-checks the character itself.
    this.mask = (game.meta.drag ? ~0xff : buttonMask(game.meta.controls)) | (game.meta.characters ? LOOK_MASK : 0)
    this.prev = this.curr = begin(game, seed, looks)
    this.unsubscribe = link.onPacket((p) => {
      // Only what the other role really sends counts as a sign of life.
      if (p.epoch !== this.epoch || p.type === this.ownPacket) return
      this.heardAt = performance.now()
      this.receive(p)
    })
  }

  abstract tick(input: Input): void
  protected abstract readonly ownPacket: 'snapshot' | 'input'
  protected abstract receive(p: Packet): void

  start() { this.heardAt = this.checkedAt = performance.now() }
  destroy() { this.unsubscribe() }

  protected get live() { return !this.result && !this.paused && this.link.status === 'open' }

  check() {
    if (this.result) this.paused = null
    if (this.result || this.link.status !== 'open') return
    const now = performance.now()
    const gap = now - this.checkedAt
    this.checkedAt = now
    if (gap > SUSPENDED_MS) {
      // Our own page was frozen, so the silence says nothing about the opponent.
      this.heardAt = now
      if (this.awaySince !== null) this.awaySince += gap
    } else if (this.paused) this.awayTotal += gap
    if (!this.link.peerHidden && now - this.heardAt <= AWAY_AFTER_MS) {
      this.awaySince = this.paused = null
      return
    }
    this.awaySince ??= now
    this.paused = 'opponent-away'
    if (now - this.awaySince >= CLOSE_AFTER_MS || this.awayTotal >= MAX_AWAY_MS) this.link.close()
  }
}

const TICKS_PER_SNAPSHOT = STEP_HZ / SNAPSHOT_HZ
const MAX_QUEUE = 16
const TRIM_EVERY = 30
/** The host's own buttons wait this share of the round trip, so the guest hears of them in time. */
const DELAY_SHARE = 0.4
/** The wait changes by one step at a time, this often, so nobody notices it move. */
const DELAY_EVERY = 20

export class HostMatch<S> extends OnlineMatch<S> {
  protected readonly ownPacket = 'snapshot'
  private stepNo = 0
  private ticks = 0
  private inputs: [Input, Input] = [0, 0]
  /** The guest is there; until then the match waits at step 0. */
  private guestReady = false
  private queue: { seq: number; input: Input }[] = []
  private received = 0
  private ack = 0
  private lowestQueue = Infinity
  /** Our own buttons, pressed but not yet played. */
  private coming: Input[] = []
  private delay = 0
  /** Steps between the guest pressing something and hearing back, smoothed. */
  private roundTrip = 0

  constructor(game: GameModule<S, any>, link: PeerLink, seed: number, look: Input = 0) {
    super(game, link, seed, [look, 0])
  }

  get hudState() { return this.curr }

  tick(input: Input) {
    this.check()
    if (this.live && this.guestReady) {
      this.prev = this.game.clone(this.curr)
      this.inputs[0] = this.nextOwnInput(input & this.mask)
      this.inputs[1] = this.nextGuestInput()
      this.game.step(this.curr, this.inputs)
      this.stepNo++
      this.result = this.game.result(this.curr)
      if (this.result) {
        this.link.sendEvent(writeFinal(this.epoch, this.stepNo, this.result.winner, this.game.encode(this.curr)))
      }
    } else {
      this.prev = this.curr
    }
    // Snapshots continue while paused so the guest knows we are here.
    if (!this.result && this.guestReady && ++this.ticks % TICKS_PER_SNAPSHOT === 0) {
      this.link.sendState(writeSnapshot(this.epoch, this.stepNo, this.ack, this.inputs[0], this.game.encode(this.curr), this.coming))
    }
  }

  protected receive(p: Packet) {
    if (p.type !== 'input') return
    this.guestReady = true
    // The guest repeats every input we have not confirmed, so their number is the round trip.
    this.roundTrip += (p.inputs.length - this.roundTrip) * 0.05
    const first = p.lastSeq - p.inputs.length + 1
    for (let i = 0; i < p.inputs.length; i++) {
      const seq = first + i
      if (seq <= this.received) continue
      this.received = seq
      this.queue.push({ seq, input: p.inputs[i]! & this.mask })
    }
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE)
  }

  private nextOwnInput(input: Input): Input {
    if (this.stepNo % DELAY_EVERY === 0) {
      this.delay += Math.sign(Math.min(MAX_COMING, Math.round(this.roundTrip * DELAY_SHARE)) - this.delay)
    }
    this.coming.push(input)
    if (this.coming.length <= this.delay) return this.inputs[0]
    let next = this.coming.shift()!
    while (this.coming.length > this.delay) next = merge(next, this.coming.shift()!) // a shorter wait must not lose a press
    return next
  }

  private nextGuestInput(): Input {
    // A queue that never runs low is only delay, so shorten it. Skipped presses are merged, not lost.
    this.lowestQueue = Math.min(this.lowestQueue, this.queue.length)
    let extra = 0
    if (this.stepNo % TRIM_EVERY === 0) {
      extra = Math.max(0, this.lowestQueue - 2)
      this.lowestQueue = Infinity
    }
    let merged = 0
    for (; extra > 0; extra--) merged = merge(merged, this.queue.shift()!.input)
    const next = this.queue.shift()
    if (!next) return this.inputs[1] // late: assume the guest is still holding the same buttons
    this.ack = next.seq
    return merge(merged, next.input)
  }
}

/** Without news from the host for this many steps, stop guessing. */
const MAX_PENDING = 60
/** With no word from the host for this many steps, take it that they stopped running. */
const TRUST_STEPS = 4
const RUNNING = Button.Left | Button.Right
/** A drag we have no news of carries on, but slows to this share of its speed with each step. */
const CARRY = 0.85
/** On screen their drag closes this share of the gap to where we think it is with each step. */
const GLIDE = 0.2
/** How much of a correction is still to come after each step. */
const EASE = 0.88
/** After this many steps nothing of a correction is left to see. */
const SETTLE_STEPS = 40

const inside = (share: number) => Math.min(1, Math.max(0, share))

export class GuestMatch<S> extends OnlineMatch<S> {
  protected readonly ownPacket = 'input'
  hudState: S
  private predicted: S
  private latest: Extract<Packet, { type: 'snapshot' }> | null = null
  private synced = false
  private lastStep = -1
  private hostInput: Input = 0
  /** What the host will do next, as far as we have been told. */
  private coming: readonly Input[] = []
  /** The furthest drag of theirs we know of, the step it is for, and how far it moves each step. */
  private known: { step: number; at: Point | null; move: Point } = { step: 0, at: null, move: { x: 0, y: 0 } }
  /** Their drag as it is played on screen: the same place, without the small jumps. */
  private glide: Point | null = null
  /** Steps guessed since the last snapshot. */
  private ahead = 0
  /** Inputs the host has not confirmed; the last one has sequence number link.inputSeq. */
  private pending: Input[] = []
  /** What is on screen. It moves by the same rules and glides towards the prediction, so nothing jumps. */
  private shown: S | null = null
  private settling = 0
  private inputs: [Input, Input] = [0, 0]

  constructor(game: GameModule<S, any>, link: PeerLink, seed: number, look: Input = 0) {
    super(game, link, seed, [0, look])
    this.hudState = this.curr
    this.predicted = game.clone(this.curr)
    if (link.final) this.receive(link.final)
  }

  tick(input: Input) {
    this.check()
    this.applySnapshot()
    const move = this.live && this.synced && this.pending.length < MAX_PENDING
    if (move) {
      this.link.inputSeq++
      this.pending.push(input & this.mask)
      try {
        const theirs = this.guessHost()
        this.advance(this.predicted, input & this.mask, theirs)
        if (this.shown) this.advance(this.shown, input & this.mask, this.smooth(theirs))
        this.ahead++
      } catch {
        // The host sent a state the game cannot handle. Wait for a better one.
        this.synced = false
        this.shown = null
      }
    }
    if (!this.result) this.link.sendState(writeInputs(this.epoch, this.link.inputSeq, this.pending))
    this.prev = this.curr
    if (move || this.settling > 0) this.compose()
  }

  protected receive(p: Packet) {
    if (p.type === 'final') this.finish(p)
    // Only stored here, so a flood of snapshots costs one replay per step at most.
    else if (p.type === 'snapshot' && p.step > (this.latest?.step ?? this.lastStep)) this.latest = p
  }

  private finish(p: Extract<Packet, { type: 'final' }>) {
    if (this.result) return
    this.result = { winner: p.winner }
    this.paused = null
    this.latest = null
    try {
      const state = this.game.decode(p.state)
      this.game.hud(state)
      this.hudState = state
      this.replacePrediction(this.game.clone(state))
    } catch { /* keep the last good picture; the winner still counts */ }
  }

  private applySnapshot() {
    const p = this.latest
    this.latest = null
    if (!p || this.result) return
    const pendingAfter = this.link.inputSeq - p.ack
    if (pendingAfter < 0 || pendingAfter > this.pending.length) return // acks something we never sent, or goes back
    try {
      const state = this.game.decode(p.state)
      this.game.hud(state)
      const next = this.game.clone(state)
      this.hostInput = p.hostInput & this.mask
      this.coming = p.coming
      this.follow(p.step + p.coming.length)
      this.ahead = 0
      for (let i = this.pending.length - pendingAfter; i < this.pending.length; i++, this.ahead++) this.advance(next, this.pending[i]!, this.guessHost())
      this.replacePrediction(next)
      this.hudState = state
    } catch { return }
    this.lastStep = p.step
    this.pending.splice(0, this.pending.length - pendingAfter)
    this.synced = true
  }

  private replacePrediction(next: S) {
    const old = this.predicted
    const a = this.game.hud(old).score, b = this.game.hud(next).score
    this.predicted = next
    this.settling = SETTLE_STEPS
    if (!this.synced || a[0] !== b[0] || a[1] !== b[1]) this.shown = null // positions reset after a goal; blending would drag everything across the pitch
  }

  private smooth(theirs: Input): Input {
    const to = readDrag(theirs)
    if (!to) return theirs
    const { move } = this.known
    const from = this.glide ?? to
    const near = (was: number, by: number, goal: number) => inside(was + by + (goal - was - by) * GLIDE)
    this.glide = { x: near(from.x, move.x, to.x), y: near(from.y, move.y, to.y) }
    return (theirs & 0xff) | packDrag(this.glide.x, this.glide.y)
  }

  private advance(state: S, input: Input, theirs: Input) {
    if (this.game.result(state)) return
    this.inputs[0] = theirs
    this.inputs[1] = input
    this.game.step(state, this.inputs)
  }

  private lastKnown() { return (this.coming.length ? this.coming[this.coming.length - 1]! : this.hostInput) & this.mask }

  private follow(step: number) {
    const { known } = this
    const at = this.game.meta.drag ? readDrag(this.lastKnown()) : null
    const steps = step - known.step
    if (at && known.at && steps <= 0) return
    const mean = (was: number, now: number, before: number) => (was + (now - before) / steps) / 2
    const move = at && known.at
      ? { x: mean(known.move.x, at.x, known.at.x), y: mean(known.move.y, at.y, known.at.y) }
      : { x: 0, y: 0 }
    this.known = { step, at, move }
  }

  private guessHost(): Input {
    const { coming, ahead } = this
    if (ahead < coming.length) return coming[ahead]! & this.mask
    const last = this.lastKnown()
    const { at, move } = this.known
    if (at) {
      const reach = CARRY * (1 - CARRY ** (ahead - coming.length + 1)) / (1 - CARRY)
      return (last & 0xff) | packDrag(inside(at.x + move.x * reach), inside(at.y + move.y * reach))
    }
    return ahead - coming.length > TRUST_STEPS ? last & ~RUNNING : last
  }

  private compose() {
    this.settling--
    this.shown = this.shown && this.settling > 0
      ? this.game.interpolate(this.shown, this.predicted, 1 - EASE)
      : this.game.clone(this.predicted)
    this.curr = this.game.clone(this.shown)
  }
}
