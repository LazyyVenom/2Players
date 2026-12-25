import { ButtonState, listenToKeyboard } from './controls.ts'
import { Drag } from './drag.ts'
import { PeerLink } from './link.ts'
import { Listeners } from './listeners.ts'
import { AiMatch, GuestMatch, HostMatch, type Match } from './match.ts'
import { pace } from './pace.ts'
import type { MatchSession, MatchView, Peer } from './session.ts'
import { speaker } from './speaker.ts'
import { Stage } from './stage.ts'
import { Stepper } from './stepper.ts'
import { CHARACTER_SHIFT, type GameModule, type Side } from './types.ts'

const CHECK_MS = 250

export function createAiSession(o: {
  game: GameModule<any, any>; canvas: HTMLCanvasElement; surface?: HTMLElement; seed: number; character?: number
}): MatchSession {
  const look = (o.character ?? 0) << CHARACTER_SHIFT
  return run('ai', 0, o, new AiMatch(o.game, o.seed, look), look)
}

export function createOnlineSession(o: {
  game: GameModule<any, any>; canvas: HTMLCanvasElement; surface?: HTMLElement; peer: Peer; side: Side; seed: number; character?: number
}): MatchSession {
  if (!(o.peer instanceof PeerLink)) throw new Error('peer must come from the matchmaker')
  const Role = o.side === 0 ? HostMatch : GuestMatch
  const look = (o.character ?? 0) << CHARACTER_SHIFT
  return run('online', o.side, o, new Role(o.game, o.peer, o.seed, look), look)
}

export function sameView(a: MatchView, b: MatchView): boolean {
  return a.hud.score[0] === b.hud.score[0] && a.hud.score[1] === b.hud.score[1] &&
    Math.ceil(a.hud.secondsLeft) === Math.ceil(b.hud.secondsLeft) && a.hud.banner === b.hud.banner &&
    a.hud.labels?.join() === b.hud.labels?.join() &&
    a.paused === b.paused && a.hud.characters?.join() === b.hud.characters?.join() && a.result?.winner === b.result?.winner
}

function run<S>(
  kind: MatchSession['kind'], side: Side,
  { game, canvas, surface = canvas }: { game: GameModule<S, any>; canvas: HTMLCanvasElement; surface?: HTMLElement },
  match: Match<S>, look: number,
): MatchSession {
  const stage = new Stage(game, canvas, side)
  const buttons = new ButtonState()
  const playing = () => started && !match.result
  const stopKeyboard = listenToKeyboard(game.meta.controls, buttons, playing)
  const drag = game.meta.drag && game.held ? new Drag(game, stage, side, surface, () => game.held!(match.curr, side), playing) : null
  const stepper = new Stepper()
  const hear = game.listen?.(side)
  const views = new Listeners<MatchView>()
  let started = false
  let destroyed = false
  let frame = 0
  let timer: ReturnType<typeof setInterval> | undefined

  const currentView = (): MatchView => ({ hud: game.hud(match.hudState), result: match.result, paused: match.paused })
  let view = currentView()
  const publish = () => {
    const next = currentView()
    if (sameView(view, next)) return
    view = next
    views.emit(view)
  }

  const step = () => match.tick((drag ? drag.read(buttons.read()) : buttons.read()) | look)
  const onFrame = (now: number) => {
    frame = requestAnimationFrame(onFrame) // first, so one bad frame cannot stop the loop
    if (pace.frame(now)) stage.resize()
    const t = stepper.advance(now, step)
    stage.draw(match.prev === match.curr ? match.curr : game.interpolate(match.prev, match.curr, t))
    hear?.(match.curr, match.hudState, speaker)
    publish()
  }

  return {
    kind,
    side,
    start() {
      if (started || destroyed) return
      started = true
      stage.ready.then(() => {
        if (destroyed) return
        match.start()
        pace.restart()
        if (match.result) views.emit(view) // the result came before the start, when nobody could act on it
        timer = setInterval(() => { match.check(); publish() }, CHECK_MS)
        frame = requestAnimationFrame(onFrame)
      }, console.error)
    },
    destroy() {
      destroyed = true
      cancelAnimationFrame(frame)
      clearInterval(timer)
      stopKeyboard()
      drag?.destroy()
      stage.destroy()
      match.destroy()
      views.clear()
    },
    setTouchInput: (input) => buttons.setTouch(input),
    togglePause: () => match.togglePause?.(),
    skip: () => match.skip?.(),
    heads() {
      const at = game.heads?.(match.curr, stage.turn, side)
      return at ? [stage.share(at[0]), stage.share(at[1])] : null
    },
    /** Also reports the current view straight away. */
    subscribe(fn) {
      fn(view)
      return views.add(fn)
    },
  }
}
