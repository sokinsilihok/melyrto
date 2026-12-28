// Μόνο για τις ειδοποιήσεις: δεν κρατά αντίγραφα σελίδων, ώστε οι νέες εκδόσεις να φαίνονται αμέσως.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'Σπίτι', body: e.data ? e.data.text() : '' }; }
  const urgent = !!d.urgent;   // SOS: μένει στην οθόνη, δονεί και ξαναχτυπά αν αντικαταστήσει προηγούμενη με το ίδιο tag
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Σπίτι', {
      body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || undefined,
      requireInteraction: urgent, renotify: !!(d.tag && urgent), vibrate: urgent ? [300, 120, 300, 120, 600] : undefined,
      data: { url: d.url || './' },
    }),
    // αν η εφαρμογή είναι ανοιχτή, ανανεώνεται αμέσως η λωρίδα «Την παίρνω»
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => list.forEach(c => c.postMessage({ type: 'push' }))),
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
