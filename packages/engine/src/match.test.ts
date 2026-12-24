import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PeerLink } from './link.ts'
import { AiMatch, GuestMatch, HostMatch, type Match } from './match.ts'
import { linkPair, random, tinyGame, type Network, type Tiny } from './testing.ts'
import { MAX_PACKET, writeFinal, writeInputs, writeSnapshot } from './wire.ts'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/** Runs a match like a visible page would; `visible = false` stops ticks but not checks. */
function play(match: Match<Tiny>, input: () => number) {
  const page = { visible: true, stop() { clearInterval(a); clearInterval(b); match.destroy() } }
  match.start()
  const a = setInterval(() => { if (page.visible) match.tick(input()) }, 1000 / 60)
  const b = setInterval(() => match.check(), 250)
  return page
}

function setup(net: Partial<Network> = {}, length = 600, seed = 1) {
  const game = tinyGame(length)
  const links = linkPair(net, seed)
  const host = new HostMatch(game, links.host, 5)
  const guest = new GuestMatch(game, links.guest, 5)
  const input = { host: 0, guest: 0 }
  const hostPage = play(host, () => input.host)
  const guestPage = play(guest, () => input.guest)
  return { game, links, host, guest, input, hostPage, guestPage }
}

describe('online match', () => {
  it('shows the guest its own moves before the host confirms them', async () => {
    const t = setup({ latency: 100 }, 6000)
    await wait(500)
    t.input.guest = 2
    await wait(100) // the host cannot have heard about it yet
    expect(t.host.curr.x[1]).toBe(0)
    expect(t.guest.curr.x[1]).toBeGreaterThan(3)
  })

  it('converges on the host state over a bad network', async () => {
    const t = setup({ latency: 60, jitter: 60, loss: 0.2 }, 6000)
    const rand = random(9)
    let worstJump = 0
    let last = 0
    for (let i = 0; i < 60; i++) {
      t.input.host = rand() < 0.5 ? 2 : 1
      t.input.guest = rand() < 0.5 ? 2 : 1
      for (let j = 0; j < 6; j++) {
        await wait(1000 / 60)
        worstJump = Math.max(worstJump, Math.abs(t.guest.curr.x[1] - last))
        last = t.guest.curr.x[1]
      }
    }
    t.input.host = t.input.guest = 0
    await wait(1000)
    expect(t.host.curr.step).toBeGreaterThan(300)
    for (const i of [0, 1] as const) expect(t.guest.curr.x[i]).toBeCloseTo(t.host.curr.x[i], 1) // it glides there
    expect(t.host.curr.x).not.toEqual([0, 0])
    expect(worstJump).toBeLessThan(5)
  })

  it('does not let input delay grow after a stall', async () => {
    const t = setup({ latency: 30 }, 6000)
    await wait(500)
    t.links.net.stateDown = true
    await wait(600)
    t.links.net.stateDown = false
    await wait(2000)
    const before = t.host.curr.x[1]
    t.input.guest = 2
    await wait(150)
    expect(t.host.curr.x[1]).toBeGreaterThan(before)
  })

  it.each([1, 2, 3, 4, 5])('agrees on the result under heavy loss (run %i)', async (seed) => {
    const t = setup({ latency: 80, jitter: 80, loss: 0.5 }, 400, seed)
    t.input.guest = 2
    t.input.host = seed % 2 ? 2 : 0
    await wait(15_000)
    expect(t.host.result).not.toBeNull()
    expect(t.guest.result).toEqual(t.host.result)
    expect(t.guest.hudState).toEqual(t.host.hudState)
    expect(t.guest.curr).toEqual(t.host.curr)
  })

  it('delivers the result even if every state packet is lost at the end', async () => {
    const t = setup({ latency: 20 }, 300)
    t.input.host = 2
    await wait(4500)
    t.links.net.stateDown = true
    await wait(900)
    expect(t.host.result).toEqual({ winner: 0 })
    expect(t.guest.result).toEqual({ winner: 0 })
  })

  it('gives the result to a session created after it arrived', () => {
    const game = tinyGame()
    const { guest } = linkPair()
    guest.receiveEvent(writeFinal(0, 600, 1, game.encode(game.createState(0))))
    expect(new GuestMatch(game, guest, 1).result).toEqual({ winner: 1 })
  })

  it('waits for a guest that starts late', async () => {
    const links = linkPair({ latency: 20 })
    const host = new HostMatch(tinyGame(), links.host, 1)
    play(host, () => 2)
    await wait(3000)
    expect(host.curr.step).toBe(0)
    play(new GuestMatch(tinyGame(), links.guest, 1), () => 0)
    await wait(500)
    expect(host.curr.step).toBeGreaterThan(20)
    expect(host.paused).toBeNull()
  })
})

describe('untrusted packets', () => {
  it('ignores stale and repeated snapshots', async () => {
    const t = setup({}, 6000)
    t.input.host = 2
    await wait(1000)
    const step = t.guest.hudState.step
    t.hostPage.visible = false
    await wait(100)
    t.links.guest.receiveState(writeSnapshot(0, 3, 0, 0, t.game.encode({ step: 3, x: [77, 77], score: [9, 9] })))
    await wait(100)
    expect(t.guest.hudState.step).toBeGreaterThanOrEqual(step)
    expect(t.guest.hudState.score).toEqual([0, 0])
  })

  it('survives garbage on both sides and keeps playing', async () => {
    const t = setup({}, 6000)
    await wait(200)
    const good = t.game.encode(t.game.createState(0))
    const bad: unknown[] = [
      null, 7, {}, '', '{', 'null', '[]', '{"t":"chat"}', '{"t":"chat","text":5}', '{"t":"rematch","epoch":"x"}',
      '{"t":"chat","text":"' + 'a'.repeat(5000) + '"}',
      new ArrayBuffer(0), new ArrayBuffer(7), new ArrayBuffer(8), new ArrayBuffer(MAX_PACKET + 1),
      writeSnapshot(0, 1e6, 0, 0, new ArrayBuffer(3)),                                   // undecodable
      writeSnapshot(0, 1e6, 0, 0, new Float64Array([NaN, 0, 0, 0, 0]).buffer),           // non-finite
      writeSnapshot(0, 1e6, 4e9, 0, good),                                               // acks the future
      writeInputs(0, 4, [1, 2, 3]).slice(0, 9),                                          // truncated
      writeInputs(0, 1, [1, 2, 3]),                                                      // negative sequence
    ]
    const rand = random(3)
    for (let i = 0; i < 500; i++) {
      bad.push(Uint8Array.from({ length: Math.floor(rand() * 60) }, (_, j) => j ? rand() * 256 : 1 + rand() * 2).buffer)
    }
    for (const link of [t.links.host, t.links.guest]) for (const data of bad) {
      expect(() => { link.receiveState(data); link.receiveEvent(data) }).not.toThrow()
      await wait(1)
    }
    const step = t.host.curr.step
    await wait(500)
    expect(t.host.curr.step).toBeGreaterThan(step)
    expect(t.host.result).toBeNull()
    expect(Number.isFinite(t.guest.curr.x[1])).toBe(true)
  })

  it('never passes unknown buttons to the game', async () => {
    const t = setup({}, 6000)
    const step = vi.spyOn(t.game, 'step')
    await wait(100)
    t.input.guest = 255
    await wait(200)
    for (const [, inputs] of step.mock.calls) expect(inputs[1] & ~3).toBe(0)
  })
})

describe('rematch', () => {
  it('starts a new epoch that old packets cannot touch', async () => {
    const t = setup({ latency: 10 }, 60)
    t.input.host = 2
    await wait(2000)
    expect(t.guest.result).not.toBeNull()

    const seen: string[] = []
    t.links.host.onRematch((s) => seen.push('host ' + s))
    t.links.guest.onRematch((s) => seen.push('guest ' + s))
    t.links.host.offerRematch()
    t.links.host.offerRematch()
    await wait(50)
    expect(seen).toEqual(['guest offered-by-them'])
    t.links.guest.offerRematch()
    await wait(50)
    expect(seen).toEqual(['guest offered-by-them', 'guest agreed', 'host agreed'])
    t.hostPage.stop()
    t.guestPage.stop()

    const game = tinyGame(6000)
    const host = new HostMatch(game, t.links.host, 1)
    const guest = new GuestMatch(game, t.links.guest, 1)
    play(host, () => 0)
    play(guest, () => 0)
    const poison = game.encode({ step: 5, x: [50, 50], score: [7, 7] })
    t.links.guest.receiveState(writeSnapshot(0, 9999, 0, 0, poison))
    t.links.guest.receiveEvent(writeFinal(0, 9999, 1, poison))
    t.links.host.receiveState(writeInputs(0, 9999, [2, 2, 2]))
    await wait(500)
    expect(guest.result).toBeNull()
    expect(host.curr.x).toEqual([0, 0])
    expect(guest.hudState.score).toEqual([0, 0])
    expect(guest.hudState.step).toBeGreaterThan(10)
  })

  it('agrees when both offer at the same moment', async () => {
    const { host, guest } = linkPair({ latency: 50 })
    const agreed: string[] = []
    host.onRematch((s) => agreed.push(s))
    guest.onRematch((s) => agreed.push(s))
    host.offerRematch()
    guest.offerRematch()
    await wait(100)
    expect(agreed).toEqual(['agreed', 'agreed'])
    expect([host.epoch, guest.epoch]).toEqual([1, 1])
  })
})

describe('opponent away', () => {
  const statuses = (link: PeerLink) => {
    const seen: string[] = []
    link.onStatus((s) => seen.push(s))
    return seen
  }

  it('freezes the host when packets stop, and resumes', async () => {
    const t = setup({ latency: 20 }, 6000)
    await wait(1000)
    t.links.net.stateDown = true
    await wait(1200)
    expect(t.host.paused).toBe('opponent-away')
    expect(t.guest.paused).toBe('opponent-away')
    const step = t.host.curr.step
    await wait(5000)
    expect(t.host.curr.step).toBe(step)
    t.links.net.stateDown = false
    await wait(200)
    expect(t.host.paused).toBeNull()
    expect(t.guest.paused).toBeNull()
    t.input.guest = 2
    await wait(500)
    expect(t.host.curr.step).toBeGreaterThan(step + 20)
    expect(t.host.curr.x[1]).toBeGreaterThan(10)
  })

  it('closes both peers after 10 seconds away', async () => {
    const t = setup({ latency: 20 }, 6000)
    const host = statuses(t.links.host), guest = statuses(t.links.guest)
    await wait(1000)
    t.guestPage.visible = false
    t.links.guest.setHidden(true)
    await wait(100)
    expect(t.host.paused).toBe('opponent-away')
    await wait(9000)
    expect(host).toEqual([])
    await wait(1000)
    expect(host).toEqual(['closed'])
    expect(guest).toEqual(['closed'])
  })

  it('handles a hidden host that comes back', async () => {
    const t = setup({ latency: 20 }, 6000)
    await wait(1000)
    t.hostPage.visible = false
    t.links.host.setHidden(true)
    await wait(5000)
    expect(t.guest.paused).toBe('opponent-away')
    t.hostPage.visible = true
    t.links.host.setHidden(false)
    const step = t.host.curr.step
    await wait(500)
    expect(t.guest.paused).toBeNull()
    expect(t.host.curr.step).toBeGreaterThan(step + 20)
    expect(t.links.host.status).toBe('open')
  })

  it('does not blame the opponent when our own page was frozen', () => {
    const { host: link } = linkPair()
    const host = new HostMatch(tinyGame(), link, 1)
    host.start()
    vi.advanceTimersByTime(30_000)
    host.check()
    expect(host.paused).toBeNull()
    expect(link.status).toBe('open')
  })
})

it('runs an AI match to its result and then stands still', () => {
  const match = new AiMatch(tinyGame(120), 1)
  for (let i = 0; i < 200; i++) match.tick(0)
  expect(match.result).toEqual({ winner: 1 })
  expect(match.curr.step).toBe(120)
  expect(match.prev).toBe(match.curr)
})
