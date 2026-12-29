/* Together — service worker mínimo (PWA + Web Push) */
const CACHE = 'together-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  // Rede primeiro; cache apenas como fallback para navegação offline básica.
  if (event.request.method !== 'GET') return
  event.respondWith(
    fetch(event.request).catch(() => caches.open(CACHE).then((c) => c.match(event.request)))
  )
})

self.addEventListener('push', (event) => {
  let data = { title: 'Together', body: 'Você tem uma novidade no seu espaço compartilhado.' }
  try {
    data = event.data.json()
  } catch (_) {
    /* mantém padrão */
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      data: { url: data.url || '/' },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(clients.openWindow(url))
})
