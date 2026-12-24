// Playable preview: arrows or WASD plus space against the bot. ?watch makes it bot v bot.
import { slapball } from '../src/index.ts'
import { cardArt } from '../src/card.ts'

const canvas = document.querySelector('canvas')!
const { width, height, controls } = slapball.meta
const fit = Math.min(innerWidth / width, innerHeight / height)
const scale = fit * devicePixelRatio
canvas.width = width * scale
canvas.height = height * scale
canvas.style.width = `${width * fit}px`
const ctx = canvas.getContext('2d')!
const art = await slapball.loadArt(scale)

const show = (s: ReturnType<typeof slapball.createState>) => {
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  slapball.draw(ctx, s, art)
}
Object.assign(window, { slapball, show, cardArt })

const query = new URLSearchParams(location.search)
if (!query.has('still')) {
  let s = slapball.createState(Date.now())
  const me = slapball.createBot(Date.now() + 1), bot = slapball.createBot(Date.now())
  let held = 0
  const set = (e: KeyboardEvent, on: boolean) => {
    const c = controls.find((x) => x.keys.includes(e.code))
    if (c) { held = on ? held | c.button : held & ~c.button; e.preventDefault() }
  }
  addEventListener('keydown', (e) => set(e, true))
  addEventListener('keyup', (e) => set(e, false))
  let last = performance.now(), owed = 0
  const frame = (now: number) => {
    owed = Math.min(0.1, owed + (now - last) / 1000)
    last = now
    for (; owed >= 1 / 60; owed -= 1 / 60) slapball.step(s, [query.has('watch') ? me(s, 0) : held, bot(s, 1)])
    if (slapball.result(s)) s = slapball.createState(now)
    show(s)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
