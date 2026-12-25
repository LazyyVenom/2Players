// node apps/server/load-test.ts [--clients 300] [--seconds 15] [--pause 1500]
// Clients repeat: search, get paired, exchange signals, report ok, wait up to about `pause` ms.
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { PAGE_VERSION, parseServerMessage } from '@2p/protocol'
import type { ClientMessage, SignalData } from '@2p/protocol'
import { WebSocket } from 'ws'

const { values } = parseArgs({
  options: {
    clients: { type: 'string', default: '300' },
    seconds: { type: 'string', default: '15' },
    pause: { type: 'string', default: '1500' },
  },
})
const clients = Number(values.clients)
const seconds = Number(values.seconds)
const pause = Number(values.pause)

const CANDIDATES = 4
const sdp = 'a=x\r\n'.repeat(400) // about 2 KB, like a data-channel offer
const candidate = `candidate:${'1 udp 2113937151 '.repeat(6)}`

const allLatencies: number[] = []
const instantLatencies: number[] = []
const problems = new Map<string, number>()
const count = (problem: string) => problems.set(problem, (problems.get(problem) ?? 0) + 1)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
let pairs = 0
let running = true

function percentiles(list: number[]): string {
  const sorted = list.toSorted((a, b) => a - b)
  const at = (p: number) => (sorted[Math.floor((sorted.length - 1) * p)] ?? NaN).toFixed(1)
  return `p50 ${at(0.5)} ms, p95 ${at(0.95)} ms`
}

function openClient(port: number): Promise<WebSocket> {
  const socket = new WebSocket(`ws://localhost:${port}/ws`)
  const send = (message: ClientMessage) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
  let searchedAt = 0
  let signalsLeft = 0
  const search = () => {
    if (!running) return
    searchedAt = performance.now()
    send({ t: 'search', gameId: 'slapball', nickname: 'Load', page: PAGE_VERSION })
  }
  const sendSignals = (matchId: string, type: 'offer' | 'answer') => {
    const signal = (data: SignalData) => send({ t: 'signal', matchId, data })
    signal({ type, sdp })
    for (let i = 0; i < CANDIDATES; i++) signal({ type: 'candidate', candidate, sdpMid: '0', sdpMLineIndex: 0 })
  }
  socket.on('message', (raw) => {
    const message = parseServerMessage(raw.toString())
    if (message?.t === 'matched') {
      const latency = performance.now() - searchedAt
      allLatencies.push(latency)
      signalsLeft = CANDIDATES + 1
      if (message.role === 'host') {
        pairs++
        sendSignals(message.matchId, 'offer')
      } else instantLatencies.push(latency)
    } else if (message?.t === 'signal') {
      if (message.data.type === 'offer') sendSignals(message.matchId, 'answer')
      if (--signalsLeft === 0) {
        send({ t: 'connection', matchId: message.matchId, ok: true })
        setTimeout(search, 200 + Math.random() * pause)
      }
    } else if (message?.t !== 'searching') count(message?.t === 'error' ? message.code : (message?.t ?? 'invalid'))
  })
  socket.on('close', () => running && count('socket closed'))
  return new Promise((resolve, reject) => {
    socket.on('error', reject)
    socket.on('open', () => {
      setTimeout(search, Math.random() * pause)
      resolve(socket)
    })
  })
}

const server = spawn(process.execPath, [new URL('./src/main.ts', import.meta.url).pathname], {
  env: { ...process.env, PORT: '0', MAX_CONNECTIONS: String(clients), ALLOWED_ORIGINS: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const exited = new Promise((resolve) => server.on('exit', resolve))
const memoryMb = () => Number(execFileSync('ps', ['-o', 'rss=', '-p', String(server.pid)]).toString()) / 1024

try {
  const lines = createInterface({ input: server.stdout })
  const logged: Record<string, unknown>[] = []
  const port = await new Promise<number>((resolve, reject) => {
    server.on('exit', () => reject(new Error('server exited early')))
    lines.on('line', (line) => {
      const entry = JSON.parse(line)
      logged.push(entry)
      if (entry.event === 'listening') resolve(entry.port)
    })
  })
  const idleMb = memoryMb()

  const sockets: WebSocket[] = []
  while (sockets.length < clients) {
    const batch = Math.min(50, clients - sockets.length)
    sockets.push(...(await Promise.all(Array.from({ length: batch }, () => openClient(port)))))
  }

  const startPairs = pairs
  const startedAt = performance.now()
  let peakMb = 0
  while (performance.now() - startedAt < seconds * 1000) {
    await sleep(500)
    peakMb = Math.max(peakMb, memoryMb())
  }
  const rate = (pairs - startPairs) / ((performance.now() - startedAt) / 1000)
  running = false
  await sleep(300) // let exchanges in progress finish

  console.log(`clients             ${clients}, for ${seconds} s`)
  console.log(`pairs               ${pairs} (${rate.toFixed(1)}/s; the clients' pauses limit this, not only the server)`)
  console.log(`search to matched   ${percentiles(allLatencies)} (includes waiting for someone to search)`)
  console.log(`partner was waiting ${percentiles(instantLatencies)}`)
  console.log(`server memory       ${idleMb.toFixed(0)} MB idle, ${peakMb.toFixed(0)} MB peak`)
  console.log(`problems            ${problems.size ? JSON.stringify(Object.fromEntries(problems)) : 'none'}`)

  server.kill('SIGTERM')
  await exited
  console.log(`server's own count  ${JSON.stringify(logged.at(-1))}`)
} finally {
  server.kill('SIGKILL')
}
process.exit(problems.size ? 1 : 0)
