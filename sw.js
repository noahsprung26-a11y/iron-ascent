const C = 'ia-v8', F = ['./', 'index.html', 'style.css', 'js/data.js', 'js/foods.js', 'js/engine.js', 'js/progress.js', 'js/extras.js', 'js/notify.js', 'js/adjust.js', 'js/app.js', 'js/sync.js', 'manifest.json', 'icon.svg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Netzwerk zuerst (am Browser-Cache vorbei), Offline-Fallback aus dem Cache
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
// Klick auf eine Benachrichtigung: „Satz abhaken“ geht an die laufende App, sonst wird sie mit dem passenden Sprungziel geöffnet
self.addEventListener('notificationclick', e => {
  const n = e.notification, ck = e.action === 'ck', dest = ck ? 'ck' : (n.data && n.data.go) || (n.tag === 'ia-live' || n.tag === 'ia-rest' ? 'quest' : '');
  if (n.tag !== 'ia-live') n.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs[0];
    if (c) { c.postMessage(ck ? { t: 'ck' } : { t: 'go', go: dest }); return ck ? null : c.focus(); }
    return self.clients.openWindow('index.html' + (dest ? '?go=' + dest : ''));
  }));
});
