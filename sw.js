// Keeps the game's files on the phone so they aren't downloaded again every visit.
// Live play (Firebase) always goes over the network. When any game file changes, VER changes,
// the browser notices this small file is different and fetches the new set once.
const VER = 'tt-90972131ff31', FILES = ["./", "index.html", "app.js", "srd.js", "rules.js", "bf.js", "bf-rules.js", "props.js", "side.js", "icons.js", "stl.js", "hero.svg", "book-core.js", "book-fg.js", "book-tnt.js", "guide.js", "net.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "lib/firebase-app-compat.js", "lib/firebase-auth-compat.js", "lib/firebase-database-compat.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Firebase and other sites: straight to the network
  e.respondWith(caches.open(VER).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(r => { if (r.ok && r.type === 'basic') c.put(e.request, r.clone()); return r; }).catch(() => c.match('./')))));
});
