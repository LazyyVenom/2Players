import { createHmac, randomBytes } from 'node:crypto'
import type { Relay } from '@2p/protocol'

/** Long enough for a run of rematches. */
const VALID_SECONDS = 4 * 3600

/** Makes a fresh login for the relay (coturn, `use-auth-secret`) for one player in one match. */
export function relayLogins(urls: string[], secret: string): (() => Relay) | undefined {
  if (!urls.length || !secret) return undefined
  return () => {
    const username = `${Math.floor(Date.now() / 1000) + VALID_SECONDS}:${randomBytes(6).toString('hex')}`
    return { urls, username, credential: createHmac('sha1', secret).update(username).digest('base64') }
  }
}
