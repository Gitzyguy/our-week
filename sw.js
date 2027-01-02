'use strict';
// The version is added to each address, so the web host cannot hand out an older copy of one file and mix two versions.
// Keeps a copy of the app files so it works with no internet. Raise V on every release, with BUILD in main.js.
const V = 'our-week-v13', FILES = ['./', 'index.html', 'boot.js', 'style.css', 'print.css', 'time.js', 'repeat.js', 'starter.js', 'store.js', 'ui.js', 'plan.js', 'form.js', 'drag.js', 'week.js', 'today.js', 'print.js', 'more.js', 'family.js', 'game.js', 'feed.js', 'fields.js', 'map.js', 'season.js', 'notices.js', 'kid.js', 'main.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f + '?' + V, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Only this app's old copies are removed. Other apps on the same address are left alone.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('our-week-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
