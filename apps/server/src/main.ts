import { relayLogins } from './relay.ts'
import { startServer } from './server.ts'

function numberFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name] || fallback)
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number`)
  return value
}

const list = (name: string) => (process.env[name] ?? '').split(',').map((s) => s.trim()).filter(Boolean)

const server = await startServer({
  port: numberFromEnv('PORT', 8787),
  host: process.env.HOST || undefined,
  maxConnections: numberFromEnv('MAX_CONNECTIONS', 5000),
  allowedOrigins: list('ALLOWED_ORIGINS'),
  trustProxy: process.env.TRUST_PROXY === '1',
  relay: relayLogins(list('TURN_URLS'), process.env.TURN_SECRET ?? ''),
})

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => void server.stop())
