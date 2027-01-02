'use strict';
// Loaded first. If the app cannot start, this says so and offers a fresh copy, instead of leaving a blank screen.
// A fresh copy replaces only the app's own files. The schedule is kept in separate storage and is never touched here.
const Boot = (() => {
  let up = false, shown = false;
  const fresh = async () => {
    if (navigator.onLine === false) return location.reload(); // without internet the files on this device are all there is
    try { if (!(await fetch('sw.js', { cache: 'reload' })).ok) throw 0; } catch { return location.reload(); } // nothing is cleared unless a new copy can be fetched
    try { if (window.caches) for (const k of await caches.keys()) if (k.startsWith('our-week-')) await caches.delete(k); const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) await r.unregister(); await Promise.all([...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(x => fetch(x.src || x.href, { cache: 'reload' }))); } catch {}
    location.replace(location.pathname + '?fresh=' + Date.now());
  };
  const stuck = why => {
    if (up || shown) return; shown = true; console.warn('Could not start: ' + why);
    const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; }, box = el('div', '', 'hello'), b = el('button', 'Try again', 'btn main'); b.type = 'button'; b.onclick = fresh;
    box.append(el('h1', 'The app did not start'), el('p', 'This can happen right after an update. Your schedule is safe. Tap the button to get a fresh copy. It needs the internet.'), b, el('p', 'Details: ' + why, 'sub')); document.getElementById('view').replaceChildren(box);
  };
  addEventListener('error', e => { if (!up) stuck(e.target && e.target.src ? 'missing ' + e.target.src.split('/').pop() : e.message || 'unknown'); }, true);
  addEventListener('unhandledrejection', e => { if (!up) stuck(String(e.reason && e.reason.message || e.reason)); });
  setTimeout(() => stuck('it took too long'), 12000);
  return { ready() { up = true; if (location.search) history.replaceState(null, '', location.pathname); } };
})();
