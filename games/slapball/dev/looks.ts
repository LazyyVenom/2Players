// node games/slapball/dev/looks.ts [old src dir]: character sheets, same-character check, portraits,
// and, given a copy of an older src, a before and after of the hall. Writes into dev/shots.
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = new URL('../../..', import.meta.url).pathname
const out = new URL('./shots/', import.meta.url).pathname
const old = process.argv[2]
mkdirSync(out, { recursive: true })
const server = await createServer({
  root, configFile: false, logLevel: 'error', cacheDir: '/tmp/slapball-vite',
  server: { port: 5393, host: '127.0.0.1', fs: { strict: false } },
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } })
  page.on('pageerror', (e) => console.error('page error:', e.message))
  await page.goto('http://127.0.0.1:5393/games/slapball/dev/preview.html?still')
  await page.waitForFunction(() => 'show' in window)
  await page.addStyleTag({ content: 'html,body{overflow:visible!important;height:auto!important;background:#fff!important}canvas,svg{position:static!important;margin:0!important;display:inline-block!important}' })

  const save = async (name: string) => page.screenshot({ path: `${out}${name}.png`, fullPage: true })

  // Phone landscape is 390 px high for 480 units, at two device pixels each.
  await page.evaluate(async () => {
    const g = (window as any).slapball
    const k = (390 / 480) * 2
    const art = await g.loadArt(k)
    const full = document.createElement('canvas')
    full.width = 960 * k; full.height = 480 * k
    const ctx = full.getContext('2d')!
    Object.assign(window, { render(s: any, grey = false, mod = g, a = art) {
      ctx.setTransform(k, 0, 0, k, 0, 0)
      ctx.filter = 'none'
      mod.draw(ctx, s, a)
      const c = document.createElement('canvas')
      c.width = full.width; c.height = full.height
      const d = c.getContext('2d')!
      if (grey) d.filter = 'grayscale(1)'
      d.drawImage(full, 0, 0)
      return c
    }, crop(c: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
      const o = document.createElement('canvas')
      o.width = w * k; o.height = h * k
      o.getContext('2d')!.drawImage(c, -x * k, -y * k)
      return o
    }, k })
  })

  for (const side of [0, 1]) {
    await page.evaluate((side) => {
      const w = window as any, g = w.slapball
      document.body.innerHTML = ''
      document.body.style.width = '1720px'
      for (let look = 0; look < g.meta.characters.length; look++) {
        for (const pose of ['idle', 'yell', 'glum', 'run', 'swing', 'kick', 'jump']) {
          const s = g.createState(1)
          s.phase = 1; s.phaseT = 0; s.ball.x = 440; s.ball.y = 30
          const inputs = (b: number) => side ? [0, b | look << 4] : [b | look << 4, 0]
          const go = (b: number, n: number) => { for (let i = 0; i < n; i++) { s.ball.x = 440 * (side ? 1 : -1) * -1; s.ball.y = 60; s.ball.vx = s.ball.vy = 0; s.ball.hitT = 0; g.step(s, inputs(b)) } }
          go(0, 3)
          const p = s.players[side]
          if (pose === 'run') go(side ? 1 : 2, 12)
          if (pose === 'swing') go(8, 8)
          if (pose === 'kick') { go(8, 1); p.kick = 1; go(8, 8) }
          if (pose === 'jump') go(4, 9)
          if (pose === 'yell') { s.phase = 2; s.scorer = side }
          if (pose === 'glum') { s.phase = 2; s.scorer = 1 - side }
          document.body.append(w.crop(w.render(s), p.x + 480 - (side ? 84 : 66), 108, 150, 272))
        }
      }
    }, side)
    await page.setViewportSize({ width: 1720, height: 900 })
    await save(side ? 'cast-right' : 'cast-left')
  }

  await page.evaluate(() => {
    const w = window as any, g = w.slapball
    document.body.innerHTML = ''
    document.body.style.width = '1580px'
    for (const pair of [[3, 3], [5, 5], [2, 4], [0, 1]]) {
      const s = g.createState(5), a = g.createBot(3), b = g.createBot(6)
      for (let i = 0; i < 190; i++) g.step(s, [a(s, 0) | pair[0]! << 4, b(s, 1) | pair[1]! << 4])
      const c = w.render(s)
      c.style.width = '780px'
      document.body.append(c)
    }
  })
  await page.setViewportSize({ width: 1580, height: 800 })
  await save('pairs')

  await page.evaluate(async () => {
    const { portraits } = await import('../src/portraits.ts')
    document.body.style.width = '960px'
    document.body.innerHTML = portraits.map((p) => `<div style="display:inline-block;width:320px;height:320px;background:#fbf5e4">${p}</div>`).join('')
      + portraits.map((p) => `<div style="display:inline-block;width:72px;height:72px;margin:12px;background:#1f5fa8">${p}</div>`).join('')
  })
  await page.setViewportSize({ width: 960, height: 740 })
  await save('portraits')

  if (old) {
    await page.evaluate(async (path) => {
      const w = window as any, g = w.slapball
      const before = (await import(/* @vite-ignore */ `/@fs${path}/index.ts`)).slapball
      const oldArt = await before.loadArt(w.k)
      document.body.innerHTML = ''
      document.body.style.width = '1580px'
      for (const grey of [false, true]) {
        for (const [mod, art] of [[before, oldArt], [g, undefined]]) {
          const s = mod.createState(5), a = mod.createBot(3), b = mod.createBot(6)
          for (let i = 0; i < 232; i++) mod.step(s, [a(s, 0), b(s, 1) | (mod === g ? 16 : 0)])
          const c = art ? w.render(s, grey, mod, art) : w.render(s, grey)
          c.style.width = '780px'
          document.body.append(c)
        }
      }
    }, old)
    await page.setViewportSize({ width: 1580, height: 800 })
    await save('hall-before-after')
  }
} finally {
  await browser.close()
  await server.close()
}
