// JigsawMult service worker
// Cache strategy:
//   /assets/*         → cache-first (content-hashed filenames)
//   navigations       → network-first, fallback /index.html
//   everything else   → stale-while-revalidate
// Firebase/RTDB/Firestore endpoints are bypassed entirely.

const CACHE = 'jigsawmult-v1'
const BYPASS = [
  'firebaseio.com',
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'googleapis.com/storage',
]

function isBypassed(url) {
  return BYPASS.some((host) => url.includes(host))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(['/index.html'])),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = request.url

  // Always bypass Firebase and non-GET requests
  if (request.method !== 'GET' || isBypassed(url)) return

  const isAsset = url.includes('/assets/')
  const isNavigation = request.mode === 'navigate'

  if (isAsset) {
    // Cache-first: hashed filenames never change
    event.respondWith(
      caches.match(request).then(
        (cached) => cached || fetch(request).then((res) => {
          const clone = res.clone()
          caches.open(CACHE).then((c) => c.put(request, clone))
          return res
        }),
      ),
    )
    return
  }

  if (isNavigation) {
    // Network-first; fall back to /index.html for SPA routing
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html')),
    )
    return
  }

  // Stale-while-revalidate for fonts, static files, etc.
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request).then((cached) => {
        const network = fetch(request).then((res) => {
          cache.put(request, res.clone())
          return res
        })
        return cached || network
      }),
    ),
  )
})
