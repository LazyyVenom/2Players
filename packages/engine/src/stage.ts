import { pace } from './pace.ts'
import type { GameModule, Point, Side, Turn } from './types.ts'

const MAX_DPR = 2
/** The same as .pitch in the page's styles: it shows for a moment when the picture shakes. */
const BEHIND = '#d3cfc1'

/** Backing-store size and the centred, aspect-preserving transform for a CSS box. */
export function fit(cssWidth: number, cssHeight: number, dpr: number, gameWidth: number, gameHeight: number) {
  const ratio = Math.min(Math.max(dpr, 1), MAX_DPR)
  const width = Math.max(1, Math.round(cssWidth * ratio))
  const height = Math.max(1, Math.round(cssHeight * ratio))
  const scale = Math.min(width / gameWidth, height / gameHeight)
  return { width, height, scale, x: (width - gameWidth * scale) / 2, y: (height - gameHeight * scale) / 2 }
}

/** Draws a game onto a canvas. The canvas must get its size from CSS, not from its width attribute. */
export class Stage<S, A> {
  /** Resolves once there is art to draw with. */
  readonly ready: Promise<void>
  private art: { value: A } | null = null
  private artScale = 0
  private loading = false
  private destroyed = false
  private box = { width: 1, height: 1, scale: 1, x: 0, y: 0 }
  /** How the drawing is turned on this screen. */
  turn: Turn = 0
  /** CSS pixels per logical unit. */
  cssScale = 1
  private side: Side
  private ctx: CanvasRenderingContext2D
  private observer: ResizeObserver
  private game: GameModule<S, A>
  private canvas: HTMLCanvasElement

  constructor(game: GameModule<S, A>, canvas: HTMLCanvasElement, side: Side) {
    this.game = game
    this.side = side
    this.canvas = canvas
    const ctx = canvas.getContext('2d', { alpha: false }) // a solid picture is quicker to put on screen
    if (!ctx) throw new Error('2D canvas is not available')
    this.ctx = ctx
    this.measure()
    this.ready = this.loadArt()
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    window.addEventListener('resize', this.resize) // also fires when devicePixelRatio changes
  }

  draw(state: S) {
    if (!this.art) return
    const { ctx, box } = this
    const { width, height } = this.game.meta
    if (this.canvas.width !== box.width) this.canvas.width = box.width
    if (this.canvas.height !== box.height) this.canvas.height = box.height
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = BEHIND
    ctx.fillRect(0, 0, box.width, box.height)
    ctx.save()
    const { scale: k, x, y } = box
    if (this.turn === 0) ctx.setTransform(k, 0, 0, k, x, y)
    else if (this.turn < 0) ctx.setTransform(0, -k, k, 0, x, y + width * k)
    else ctx.setTransform(0, k, -k, 0, x + height * k, y)
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()
    this.game.draw(ctx, state, this.art.value, this.turn, this.side)
    ctx.restore()
  }

  /** A direction on the screen, as a direction on the drawing. */
  unturn(x: number, y: number): Point {
    return this.turn === 0 ? { x, y } : this.turn < 0 ? { x: -y, y: x } : { x: y, y: -x }
  }

  /** A place on the page, in logical units. */
  locate(clientX: number, clientY: number): Point {
    const { width, height } = this.game.meta
    const box = this.canvas.getBoundingClientRect()
    const from = this.unturn((clientX - box.left - box.width / 2) / this.cssScale, (clientY - box.top - box.height / 2) / this.cssScale)
    return { x: width / 2 + from.x, y: height / 2 + from.y }
  }

  /** A place on the drawing, as shares of the picture's width and height on screen. */
  share({ x, y }: Point): Point {
    const across = x / this.game.meta.width, down = y / this.game.meta.height
    return this.turn === 0 ? { x: across, y: down } : this.turn < 0 ? { x: down, y: 1 - across } : { x: 1 - down, y: across }
  }

  destroy() {
    this.destroyed = true
    this.observer.disconnect()
    window.removeEventListener('resize', this.resize)
  }

  private measure() {
    const { clientWidth, clientHeight } = this.canvas
    if (!clientWidth || !clientHeight) return
    const { width, height, drag } = this.game.meta
    const dpr = Math.min(window.devicePixelRatio, pace.sharpness)
    this.turn = drag && clientHeight > clientWidth ? (this.side === 0 ? -1 : 1) : 0
    this.box = this.turn === 0
      ? fit(clientWidth, clientHeight, dpr, width, height)
      : fit(clientWidth, clientHeight, dpr, height, width)
    this.cssScale = this.box.scale * clientWidth / this.box.width
  }

  /** Also called when the sharpness changes. */
  resize = () => {
    this.measure()
    const change = this.box.scale / this.artScale
    if (!this.loading && (change > 1.25 || change < 0.6)) this.loadArt().catch(console.error)
  }

  private async loadArt() {
    this.loading = true
    const scale = this.box.scale
    try {
      const art = await this.game.loadArt(scale)
      if (this.destroyed) return
      this.art = { value: art }
    } finally {
      this.artScale = scale // set on failure too, so a broken asset is not retried on every resize event
      this.loading = false
    }
    this.resize()
  }
}
