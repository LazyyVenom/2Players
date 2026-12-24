// node games/slapball/dev/shots.ts: renders chosen moments at phone and desktop sizes into dev/shots.
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = new URL('../../..', import.meta.url).pathname
const out = new URL('./shots/', import.meta.url).pathname
mkdirSync(out, { recursive: true })
const server = await createServer({
  root, configFile: false, logLevel: 'error', cacheDir: '/tmp/slapball-vite', server: { port: 5391, host: '127.0.0.1' },
})
await server.listen()
const browser = await chromium.launch()
try {
  for (const [name, viewport, deviceScaleFactor] of [
    ['phone', { width: 844, height: 390 }, 2], ['desktop', { width: 1280, height: 720 }, 1],
  ] as const) {
    const page = await browser.newPage({ viewport, deviceScaleFactor })
    page.on('pageerror', (e) => console.error('page error:', e.message))
    await page.goto('http://127.0.0.1:5391/games/slapball/dev/preview.html?still')
    await page.waitForFunction(() => 'show' in window)
    for (const moment of ['kickoff', 'swing', 'kick', 'contact', 'air', 'landing', 'goal', 'over']) {
      const found = await page.evaluate((want) => {
        const w = window as unknown as { slapball: any; show(s: any): void }
        const s = w.slapball.createState(11)
        const a = w.slapball.createBot(5), b = w.slapball.createBot(8)
        for (let i = 0; i < 9000; i++) {
          w.slapball.step(s, [a(s, 0), b(s, 1)])
          const [p, q] = s.players
          const hit = want === 'kickoff' ? i === 60
            : want === 'swing' ? i > 400 && s.phase === 1 && (p.swing === 7 || q.swing === 7)
            : want === 'kick' ? s.phase === 1 && ((p.kick && p.swing === 9 && p.hit) || (q.kick && q.swing === 9 && q.hit))
            : want === 'contact' ? s.ball.hitT === 3
            : want === 'air' ? i > 200 && p.y < 350 && p.vy < 0 && s.phase === 1
            : want === 'landing' ? i > 300 && (p.landT === 5 || q.landT === 5) && s.phase === 1
            : want === 'goal' ? s.phase === 2 && s.phaseT === 78
            : s.phase === 3
          if (hit) { w.show(s); return true }
        }
        return false
      }, moment)
      if (!found) console.log('never saw', moment)
      await page.screenshot({ path: `${out}${name}-${moment}.png` })
    }
    await page.close()
  }
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } })
  await page.goto('http://127.0.0.1:5391/games/slapball/dev/preview.html?still')
  await page.waitForFunction(() => 'cardArt' in window)
  await page.evaluate(() => { document.body.innerHTML = (window as unknown as { cardArt: string }).cardArt })
  await page.screenshot({ path: `${out}card.png` })
} finally {
  await browser.close()
  await server.close()
}
