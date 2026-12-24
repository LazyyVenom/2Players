const DEFAULT_STUN = 'stun:stun.l.google.com:19302'

export function wsUrl() {
  const configured = import.meta.env.VITE_WS_URL as string | undefined
  if (configured) return configured
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
}

/** VITE_STUN_URLS is a comma-separated list. Set it empty to use none. */
export function parseStun(list: string | undefined): RTCIceServer[] {
  const urls = (list ?? DEFAULT_STUN).split(',').map((s) => s.trim()).filter(Boolean)
  return urls.length > 0 ? [{ urls }] : []
}

export const iceServers = () => parseStun(import.meta.env.VITE_STUN_URLS as string | undefined)
