import { isIP } from 'node:net'

/** Turns a client address into the key that limits are counted under, or undefined if it is not an
 *  address. An IPv6 customer often controls a whole /56, so all of it counts as one address. */
export function addressKey(value: string | string[] | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const ip = value.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '')
  const version = isIP(ip)
  if (version === 4) return ip
  if (version !== 6) return undefined
  const [head = '', tail] = ip.split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const groups = [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end]
  const [a, b, c, d] = groups.map((group) => parseInt(group, 16))
  return [a, b, c, d! >> 8].map((n) => n!.toString(16)).join(':') + '::/56'
}
