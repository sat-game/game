/* OUTPOST service worker: makes the hosted copy (GitHub Pages) open offline after the first visit.
   Registered by index.html only over http(s); a file:// copy and dist/outpost.html never use it.

   Deploying a change: bump VERSION below (any new string). The new worker installs beside the old one, precaches every file
   again, and on activation deletes the old cache. index.html is network-first, so an online visit picks up a new index.html
   at once; the CSS / JS it lists are cache-first and change only when VERSION changes. Keep FILES in step with index.html
   (tools/checks-core.js fails when a css/js file listed in index.html is missing here). */
'use strict';
const VERSION = 'outpost-2026-12-07-r2qa';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'css/fonts.css', 'css/base.css', 'css/hub.css', 'css/asteroids.css', 'css/rig.css', 'css/bluff.css',
  'js/kit.js', 'js/answers.js', 'js/expr.js', 'js/figs.js', 'js/skills.js', 'js/content-reflex.js', 'js/content-briefs.js', 'js/content-claims.js',
  'js/core.js', 'js/art.js', 'js/game-asteroids.js', 'js/game-rig.js', 'js/game-bluff.js', 'js/hub.js'
];

self.addEventListener('install', e => {
  /* cache: 'reload' skips the browser's HTTP cache, so a new VERSION really fetches fresh files */
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k.indexOf('outpost-') === 0).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isPage = req => req.mode === 'navigate' || /\/(index\.html)?$/.test(new URL(req.url).pathname);
/* index.html: the network first (3 s at most), the cached copy when offline or slow */
function networkFirst(req) {
  return caches.open(VERSION).then(cache => new Promise(resolve => {
    let settled = false;
    const fallback = () => cache.match('index.html').then(r => r || cache.match('./')).then(r => { if (!settled) { settled = true; resolve(r || Response.error()); } });
    const timer = setTimeout(fallback, 3000);
    fetch(req).then(res => {
      if (res && res.ok) cache.put('index.html', res.clone());
      clearTimeout(timer);
      if (!settled) { settled = true; resolve(res); }
    }, () => { clearTimeout(timer); fallback(); });
  }));
}
/* everything else of ours: the cache first, the network (and the cache filled) when it is not there */
function cacheFirst(req) {
  return caches.open(VERSION).then(cache => cache.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  })));
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;   // anything foreign: the browser's business (the fonts are ours: css/fonts.css)
  e.respondWith(isPage(req) ? networkFirst(req) : cacheFirst(req));
});
