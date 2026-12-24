// Prototype only: not a GameModule and not part of the site. Run with `npx vite prototypes/air-hockey`.
// Before it becomes a game it needs a deterministic step, encode/decode and a home in games/.
import '@fontsource-variable/archivo/wdth.css'
import { portraits } from '@2p/slapball/portraits'
import { slapball } from '@2p/slapball'
const W = 960, H = 480, RAIL = 22, GOAL = 78, MR = 38, PR = 21, DT = 1 / 240
type M = { x: number; y: number; vx: number; vy: number }
type P = M & { hot: number; still: number }
const INK = '#1c2230', RED = '#d8392b', YEL = '#f4c20d', PAPER = '#fbf4e3', BLUE = '#1f5fa8'
const MODES: Record<string, string> = { classic: 'Classic', two: 'Two pucks', bump: 'Bumpers' }
const LOOKS: Record<string, string> = { ice: 'Pale table', court: 'Court table' }
const FACES: Record<string, string> = { face: 'Faces', plain: 'Plain mallets' }
const q = new URLSearchParams(location.search)
const S: Record<string, string> = { mode: q.get('mode') ?? 'classic', look: q.get('look') ?? 'ice', face: q.get('face') ?? 'face' }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const cast = slapball.meta.characters!
const url = (i: number) => `data:image/svg+xml,${encodeURIComponent(portraits[i]!)}`
const imgs = portraits.map((_, i) => { const m = new Image(); m.src = url(i); return m })
const POSTS = [{ x: 480, y: 120 }, { x: 480, y: 360 }], POST_R = 24
let botLeft = false
let me = 0, them = 1, score = [0, 0], clock = 60, wait = 0, banner = '', phase: 'ready' | 'play' | 'goal' | 'over' = 'ready', paused = false
let m: [M, M], pucks: P[] = [], marks: { x: number; y: number; t: number; big: boolean }[] = [], shake = 0, scraps = 0, scrapSide = 1, late = false, plan = [0, 0], seen = [0, 0]
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const puck = (x: number, y: number, vy = 0): P => ({ x, y, vx: 0, vy, hot: 0, still: 0 })
function serve(to: number) {
  m = [{ x: 170, y: 240, vx: 0, vy: 0 }, { x: 790, y: 240, vx: 0, vy: 0 }]
  const x = to === 0 ? 330 : 630
  pucks = S.mode === 'two' ? [puck(330, 170), puck(630, 310)] : [puck(x, 240)]
  phase = 'ready'; wait = 0.9; banner = 'Ready'
}
function start() { score = [0, 0]; clock = 60; late = false; paused = false; do them = Math.floor(Math.random() * 6); while (them === me); serve(Math.random() < 0.5 ? 0 : 1); wait = 1.6; $('#overlay').innerHTML = ''; hud() }
/** x and y of -1, 0 or 1: the same four buttons the site already has. */
function drive(a: M, side: number, dx: number, dy: number, top = 640) {
  const k = dx && dy ? Math.SQRT1_2 : 1, acc = 5200 * DT
  a.vx += clamp(dx * k * top - a.vx, -acc, acc); a.vy += clamp(dy * k * top - a.vy, -acc, acc)
  // Too far apart at the centre line to pin a puck between them.
  const lo = side ? W / 2 + MR + PR + 4 : RAIL + MR, hi = side ? W - RAIL - MR : W / 2 - MR - PR - 4
  const x = a.x + a.vx * DT, y = a.y + a.vy * DT
  a.x = clamp(x, lo, hi); a.y = clamp(y, RAIL + MR, H - RAIL - MR)
  if (a.x !== x) a.vx = 0
  if (a.y !== y) a.vy = 0
}
function bot(side: number): [number, number] {
  const a = m[side]!, f = side ? -1 : 1
  // Mirror everything so the bot always thinks it is on the left.
  const see = pucks.map((p) => ({ x: side ? W - p.x : p.x, y: p.y, vx: p.vx * f, vy: p.vy }))
  const p = see.reduce((b, c) => (c.x - (c.vx < 0 ? 200 : 0) < b.x - (b.vx < 0 ? 200 : 0) ? c : b))
  const ax = side ? W - a.x : a.x
  // A fresh idea each time the puck comes over: straight at a corner of the goal, or off a rail.
  const over = p.x < W / 2 ? 1 : 0
  if (over !== seen[side]) { seen[side] = over; plan[side] = Math.random() }
  const r = plan[side]!, goalY = r < 0.3 ? -154 + r * 150 : r < 0.6 ? 634 - (r - 0.3) * 150 : 185 + (r - 0.6) * 275, slip = (r - 0.5) * 130
  let tx = 120, ty = 240 + (p.y - 240) * 0.45
  if (p.x < W / 2 + 10) {
    if (p.x < ax + 8) { tx = Math.max(60, p.x - 90); ty = p.y + (Math.abs(p.y - a.y) < 60 ? (a.y < 240 ? 90 : -90) : 0) } // get back behind it
    else if (p.vx > -260) { const aim = Math.atan2(goalY - p.y, W - 40 - p.x); tx = p.x - Math.cos(aim) * 30 + p.vx * 0.05; ty = p.y - Math.sin(aim) * 46 + p.vy * 0.05 }
    else { const t = clamp((p.x - 130) / -p.vx, 0, 0.6); let y = p.y + p.vy * t; if (y < 43) y = 86 - y; if (y > 437) y = 874 - y; ty = y + slip }
  } else if (p.vx < -200) { let y = p.y + p.vy * clamp((p.x - 130) / -p.vx, 0, 1); if (y < 43) y = 86 - y; if (y > 437) y = 874 - y; ty = 240 + (clamp(y, 100, 380) - 240) * 0.8 + slip }
  const dx = tx - ax, dy = ty - a.y
  return [(Math.abs(dx) > 9 ? Math.sign(dx) : 0) * f, Math.abs(dy) > 9 ? Math.sign(dy) : 0]
}
function bounce(p: P, x: number, y: number, r: number, vx: number, vy: number, e: number, mallet: boolean) {
  const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1, reach = r + PR
  if (d >= reach) return false
  const nx = dx / d, ny = dy / d; p.x = x + nx * reach; p.y = y + ny * reach
  const vn = (p.vx - vx) * nx + (p.vy - vy) * ny
  if (vn < 0) {
    p.vx -= (1 + e) * vn * nx; p.vy -= (1 + e) * vn * ny
    if (-vn > 220) { const big = -vn > 900; marks.push({ x: x + nx * r, y: y + ny * r, t: 0, big }); if (mallet) { p.hot = Math.min(6, p.hot + 1); const k = 1 + p.hot * 0.02; p.vx *= k; p.vy *= k } if (big) shake = 1 }
  }
  return true
}
function step(i0: [number, number], i1: [number, number]) {
  if (wait > 0 && (wait -= DT) <= 0) { if (phase === 'ready') { phase = 'play'; banner = ''; for (const p of pucks) p.vy = (Math.random() - 0.5) * 260 } else if (phase === 'goal') return serve(scrapSide > 0 ? 1 : 0) }
  if (phase === 'over') return
  if (phase !== 'ready') { drive(m[0], 0, ...i0, q.has('auto') || botLeft ? 470 : 640); drive(m[1], 1, ...i1, 470) }
  if (phase === 'play') { clock -= DT; if (clock <= 0) { if (score[0] === score[1]) { clock = 30; if (late) return finish(); late = true; banner = '' } else return finish() } }
  for (const p of pucks) {
    if (p.x < 4 || p.x > W - 4) continue // in the net
    p.x += p.vx * DT; p.y += p.vy * DT; const f = Math.exp(-0.22 * DT); p.vx *= f; p.vy *= f
    for (const a of m) bounce(p, a.x, a.y, MR, a.vx, a.vy, 0.9, true)
    if (S.mode === 'bump') for (const b of POSTS) if (bounce(p, b.x, b.y, POST_R, 0, 0, 1.1, false)) p.vx += p.vx >= 0 ? 12 : -12
    const inGoal = Math.abs(p.y - H / 2) < GOAL - PR * 0.6
    if (p.y < RAIL + PR) { p.y = RAIL + PR; if (p.vy < 0) p.vy *= -0.94 }
    if (p.y > H - RAIL - PR) { p.y = H - RAIL - PR; if (p.vy > 0) p.vy *= -0.94 }
    if (!inGoal) {
      if (p.x < RAIL + PR) { p.x = RAIL + PR; if (p.vx < 0) p.vx *= -0.94 }
      if (p.x > W - RAIL - PR) { p.x = W - RAIL - PR; if (p.vx > 0) p.vx *= -0.94 }
    } else if (phase === 'play' && (p.x < 4 || p.x > W - 4)) {
      const s = p.x > W / 2 ? 0 : 1; score[s]!++; scrapSide = s ? -1 : 1; scraps = 0.001; shake = 1.5; phase = 'goal'; wait = 1.5; banner = 'Goal!'; hud()
      if (late) return finish()
    }
    const v = Math.hypot(p.vx, p.vy), top = 1650; if (v > top) { p.vx *= top / v; p.vy *= top / v }
    // Both mallets can pin a puck; slide them off rather than letting it sink into the rail.
    for (const a of m) { const d = Math.hypot(p.x - a.x, p.y - a.y); if (d < MR + PR - 0.5) { const k = (MR + PR - d) / (d || 1); a.x -= (p.x - a.x) * k; a.y -= (p.y - a.y) * k } }
    p.still = v < 25 || Math.abs(p.x - W / 2) < 12 && Math.abs(p.vx) < 20 ? p.still + DT : 0
    if (p.still > 3.5 && phase === 'play') { p.still = 0; p.vx = p.x < W / 2 ? 150 : -150; p.vy = p.y < H / 2 ? 120 : -120 }
  }
  if (pucks.length > 1) { const [a, b] = pucks as [P, P], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < 2 * PR) { const nx = dx / d, ny = dy / d, o = (2 * PR - d) / 2, vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; if (vn < 0) { a.vx += vn * nx; a.vy += vn * ny; b.vx -= vn * nx; b.vy -= vn * ny } } }
}
function finish() {
  phase = 'over'; banner = ''; const won = score[0]! >= score[1]!, tie = score[0] === score[1]
  $('#overlay').innerHTML = `<div class="end"><div class="pic"><img src="${url(won ? me : them)}" alt=""></div><div class="txt"><h2 class="big">${tie ? 'Draw' : won ? 'You won' : 'AI won'}</h2><p class="big sc">${score.join('-')}</p><button class="btn" id="again">Play again <kbd>Enter</kbd></button></div></div>`
  $('#again').onclick = start; hud()
}
const c = $<HTMLCanvasElement>('canvas'), g = c.getContext('2d')!
const line = (w: number, col: string, f: () => void) => { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); f(); g.stroke() }
function draw() {
  const r = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * r); if (c.width !== w) { c.width = w; c.height = Math.round(w / 2) }
  g.setTransform(w / W, 0, 0, w / W, 0, 0)
  const pale = S.look === 'ice', top = pale ? '#e4e2d8' : '#4b7fb8', tape = pale ? 0.5 : 0.75
  if (shake > 0.05 && !matchMedia('(prefers-reduced-motion: reduce)').matches) g.translate(Math.sin(performance.now() * 0.09) * shake * 4, Math.cos(performance.now() * 0.12) * shake * 3)
  shake *= 0.86
  g.fillStyle = INK; g.fillRect(-20, -20, W + 40, H + 40); g.fillStyle = pale ? BLUE : '#c9a877'; g.fillRect(4, 4, W - 8, H - 8)
  g.fillStyle = INK; g.fillRect(RAIL - 3, RAIL - 3, W - 2 * RAIL + 6, H - 2 * RAIL + 6); g.fillStyle = top; g.fillRect(RAIL, RAIL, W - 2 * RAIL, H - 2 * RAIL)
  g.fillStyle = pale ? '#d3d1c5' : '#4273aa'; for (let x = 48; x < W - 30; x += 24) for (let y = 48; y < H - 30; y += 24) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill() }
  g.save(); g.globalAlpha = tape
  line(7, RED, () => { g.moveTo(W / 2 - 1, RAIL); g.lineTo(W / 2 + 1, H - RAIL) }); line(6, pale ? BLUE : PAPER, () => g.ellipse(W / 2, H / 2, 72, 71, 0, 0, 7))
  for (const s of [0, 1]) line(6, s ? '#d9a900' : RED, () => g.arc(s ? W - RAIL : RAIL, H / 2, 128, s ? Math.PI / 2 : -Math.PI / 2, s ? Math.PI * 1.5 : Math.PI / 2))
  g.restore()
  for (const s of [0, 1]) { g.fillStyle = INK; g.fillRect(s ? W - RAIL - 3 : -6, H / 2 - GOAL, RAIL + 9, GOAL * 2); g.fillStyle = s ? YEL : RED; for (const y of [H / 2 - GOAL - 9, H / 2 + GOAL]) { g.fillRect(s ? W - RAIL - 5 : 0, y, RAIL + 5, 9) } }
  if (S.mode === 'bump') for (const b of POSTS) { g.fillStyle = INK; g.beginPath(); g.arc(b.x, b.y, POST_R, 0, 7); g.fill(); g.fillStyle = PAPER; g.beginPath(); g.arc(b.x, b.y, POST_R - 5, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(b.x, b.y, 9, 0, 7); g.fill() }
  for (const p of pucks) {
    const v = Math.hypot(p.vx, p.vy); g.lineCap = 'butt'
    if (v > 330) { const ux = p.vx / v, uy = p.vy / v, l = Math.min(90, v * 0.08); for (const k of [-1, 0, 1]) line(5, p.hot >= 3 ? (k ? RED : YEL) : pale ? '#fff' : PAPER, () => { const ox = -uy * k * 12 - ux * 24, oy = ux * k * 12 - uy * 24; g.moveTo(p.x + ox, p.y + oy); g.lineTo(p.x + ox - ux * l * (k ? 0.6 : 1), p.y + oy - uy * l * (k ? 0.6 : 1)) }) }
    g.fillStyle = INK; g.beginPath(); g.arc(p.x, p.y, PR, 0, 7); g.fill(); g.fillStyle = p.hot >= 3 ? YEL : RED; g.beginPath(); g.arc(p.x, p.y, PR - 4, 0, 7); g.fill(); line(3, INK, () => g.arc(p.x, p.y, PR - 11, 0, 7))
  }
  m.forEach((a, s) => {
    const col = s ? YEL : RED
    g.fillStyle = INK; g.beginPath(); g.arc(a.x, a.y, MR, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(a.x, a.y, MR - 4, 0, 7); g.fill()
    const im = imgs[s ? them : me]!
    if (S.face === 'face' && im.complete && im.naturalWidth) { g.save(); g.beginPath(); g.arc(a.x, a.y, MR - 4, 0, 7); g.clip(); g.translate(a.x, a.y); g.scale(s ? -1 : 1, 1); g.drawImage(im, -MR + 1, -MR + 2, MR * 2 - 2, MR * 2 - 2); g.restore() }
    else { line(4, INK, () => g.arc(a.x, a.y, MR - 17, 0, 7)); g.fillStyle = PAPER; g.beginPath(); g.arc(a.x, a.y, MR - 19, 0, 7); g.fill() }
  })
  marks = marks.filter((k) => (k.t += 1 / 60) < 0.2)
  for (const k of marks) for (let i = 0; i < 8; i++) { const an = i * 0.785 + 0.3, r0 = 10 + k.t * 130, r1 = r0 + (k.big ? 22 : 11) * (1 - k.t * 5); line(k.big ? 5 : 3.5, i % 2 ? (k.big ? YEL : PAPER) : INK, () => { g.moveTo(k.x + Math.cos(an) * r0, k.y + Math.sin(an) * r0); g.lineTo(k.x + Math.cos(an) * r1, k.y + Math.sin(an) * r1) }) }
  if (scraps > 0) { scraps += 1 / 60; if (scraps > 1.4) scraps = 0; for (let i = 0; i < 36; i++) { const a = (i * 0.7549) % 1, b = (i * 0.5698) % 1, k = 1 - Math.exp(-scraps * 3), x = scrapSide > 0 ? W - 30 - (60 + a * 330) * k : 30 + (60 + a * 330) * k, y = H / 2 + (b - 0.5) * 420 * k; g.save(); g.translate(x, y); g.rotate(i + scraps * (3 + a * 6)); g.fillStyle = [YEL, RED, PAPER, '#2b7a58'][i % 4]!; g.fillRect(-6, -4, 12, 8); g.lineWidth = 1.6; g.strokeStyle = INK; g.strokeRect(-6, -4, 12, 8); g.restore() } }
}
let shown = ''
function hud() {
  const t = Math.max(0, Math.ceil(clock)), all = [score, t, banner, late, me, them].join(); if (all === shown) return; shown = all
  $('#s0').textContent = String(score[0]); $('#s1').textContent = String(score[1]); $('#clock').textContent = `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`; $('#clock').toggleAttribute('data-late', t <= 10 || late)
  $('#banner').textContent = banner || (late && clock > 28.5 && phase === 'play' ? 'Next goal wins' : ''); $('#p0').setAttribute('src', url(me)); $('#p1').setAttribute('src', url(them))
}
function bar() {
  $('#bar').innerHTML = ([['mode', MODES, 'Game'], ['look', LOOKS, 'Table'], ['face', FACES, 'Mallets']] as const).map(([k, o, t]) => `<div>${t} ${Object.entries(o).map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${n}</button>`).join('')}</div>`).join('') + '<div><button id="who">Change character</button></div>'
  $('#who').onclick = (e) => { me = (me + 1) % cast.length; if (me === them) them = (them + 1) % cast.length; (e.target as HTMLElement).blur(); hud() }
}
$('#bar').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (!b) return; S[b.dataset.k!] = b.dataset.v!; bar(); if (b.dataset.k === 'mode') start() }
const held = new Set<string>(), KEY: Record<string, string> = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' }
const togglePause = () => { if (phase === 'over') return; paused = !paused; $('#overlay').innerHTML = paused ? '<div class="stop"><h2 class="big">Paused</h2><p>Press P to carry on</p></div>' : '' }
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (KEY[e.code]) { e.preventDefault(); held.add(e.code) } else if (e.repeat) return
  else if (e.key === 'Enter') { if ((e.target as HTMLElement).closest('button')) return; if (phase === 'over') start(); else if (phase !== 'play') wait = Math.min(wait, 0.001) }
  else if (e.key === 'r') start(); else if (e.key === 'p') togglePause()
})
addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear())
document.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => { const k = b.dataset.b!; b.onpointerdown = (e) => { e.preventDefault(); b.releasePointerCapture?.(e.pointerId); held.add(k) }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => held.delete(k); b.oncontextmenu = (e) => e.preventDefault() })
const down = (d: string) => [...held].some((k) => (KEY[k] ?? k) === d) ? 1 : 0
const mine = (): [number, number] => [down('r') - down('l'), down('d') - down('u')]
bar(); start()
let last = performance.now(), acc = 0
const frame = (now: number) => { requestAnimationFrame(frame); acc = Math.min(0.1, acc + (now - last) / 1000); last = now; while (acc >= DT) { acc -= DT; if (!paused) step(q.has('auto') ? bot(0) : mine(), bot(1)) } draw(); hud() }
if (q.has('sim')) {
  const out: Record<string, unknown> = {}
  for (const mode of Object.keys(MODES)) for (const who of ['bot', 'still', 'mash']) { S.mode = mode; botLeft = who === 'bot'; let a = 0, b = 0, w = 0, n = 0, bad = 0
    for (; n < 40; n++) { start(); let t = 0; while ((phase as string) !== 'over' && t++ < 240 * 200) { step(who === 'bot' ? bot(0) : who === 'still' ? [0, 0] : [Math.floor(t / 60) % 2 ? 1 : -1, Math.floor(t / 97) % 2 ? 1 : -1], bot(1)); if (pucks.some((p) => !Number.isFinite(p.x) || p.x < -30 || p.x > W + 30 || p.y < 0 || p.y > H)) bad++ } a += score[0]!; b += score[1]!; if (score[0]! > score[1]!) w++; if (phase !== 'over') bad++ }
    out[`${mode} ${who}`] = `${(a / n).toFixed(1)}-${(b / n).toFixed(1)} left won ${w}/${n} bad ${bad}` }
  botLeft = false; S.mode = 'classic'; Object.assign(window, { sim: out }); start()
}
requestAnimationFrame(frame)
