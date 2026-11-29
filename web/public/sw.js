// Service worker za web push obavijesti (FCM šalje "data" poruke, mi ih prikazujemo).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { data: { title: 'OLX Praćenje', body: event.data && event.data.text() } };
  }
  const d = payload.data || {};
  const n = payload.notification || {};
  const title = d.title || n.title || 'OLX Praćenje';
  const options = {
    body: d.body || n.body || '',
    icon: '/icon.svg',
    badge: '/icon.svg',
    image: d.image || n.image || undefined,
    data: { url: d.url || '/' },
    tag: d.url || undefined,
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      // Ako je aplikacija otvorena i u fokusu, ona sama prikazuje obavijest.
      if (clients.some((c) => c.focused)) return;
      return self.registration.showNotification(title, options);
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(self.clients.openWindow(url));
});
