// Repeat visits start from the phone, and the AI can be played with no connection.
// Files under /assets/ never change once published. The page itself is always asked for first.
const CACHE = '2players-1'
const MAX_FILES = 60

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/assets/')) e.respondWith(asset(e))
  else if (request.mode === 'navigate') e.respondWith(page(e))
})

async function asset(e) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(e.request)
  if (hit) return hit
  const res = await fetch(e.request)
  if (res.ok) e.waitUntil(keep(cache, e.request, res.clone()))
  return res
}

async function page(e) {
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(e.request)
    // Every address gets the same page, so one copy is enough.
    if (res.ok) e.waitUntil(cache.put('/', res.clone()))
    return res
  } catch (error) {
    const saved = await cache.match('/')
    if (saved) return saved
    throw error
  }
}

async function keep(cache, request, res) {
  await cache.put(request, res)
  const files = (await cache.keys()).filter((r) => new URL(r.url).pathname !== '/')
  await Promise.all(files.slice(0, -MAX_FILES).map((r) => cache.delete(r)))
}
