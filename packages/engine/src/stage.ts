import type { GameModule } from './types.ts'

const MAX_DPR = 2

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
  private ctx: CanvasRenderingContext2D
  private observer: ResizeObserver
  private game: GameModule<S, A>
  private canvas: HTMLCanvasElement

  constructor(game: GameModule<S, A>, canvas: HTMLCanvasElement) {
    this.game = game
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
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
    ctx.clearRect(0, 0, box.width, box.height)
    ctx.save()
    ctx.setTransform(box.scale, 0, 0, box.scale, box.x, box.y)
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()
    this.game.draw(ctx, state, this.art.value)
    ctx.restore()
  }

  destroy() {
    this.destroyed = true
    this.observer.disconnect()
    window.removeEventListener('resize', this.resize)
  }

  private measure() {
    const { clientWidth, clientHeight } = this.canvas
    if (!clientWidth || !clientHeight) return
    this.box = fit(clientWidth, clientHeight, window.devicePixelRatio, this.game.meta.width, this.game.meta.height)
  }

  private resize = () => {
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
