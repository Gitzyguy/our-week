'use strict';
// Shows a club's field status on the day of a game or practice. A small job in the family's private repository reads the club's
// public page, because a web page may not read another site by itself. This only reads what that job saved. It never changes the schedule.
const Fields = (() => {
  const EVERY = 10 * 60000, WORDS = /^(park|parks|community|sports?|complex|soccer|center|centre|fields?|the|at|of|and|neighborhood|club|city)$/; let last = 0, busy = null;
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', data = () => State.meta.fields || null, sport = o => { const s = (data() || {}).sport || 'soccer-game'; return o.tile === s || o.tile === Feed.practiceOf(s); };
  const today = () => { const d = T.today(), t = T.now().time; return Q.between(d, d).filter(o => !o.auto && sport(o) && !Q.off(o) && (!o.end || o.end > t)); };
  function clean(f) {
    if (!f || typeof f !== 'object' || !Array.isArray(f.parks)) return null; const up = /^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d))?$/.exec(str(f.updated, 20)), at = Date.parse(f.checked);
    return { sport: /^[\w-]{1,40}$/.test(str(f.sport, 41)) ? f.sport : 'soccer-game', source: /^https:\/\//.test(f.source) ? str(f.source, 300) : '', checked: isNaN(at) ? 0 : at, ok: f.ok === true, day: up && T.isDate(up[1]) ? up[1] : null, time: up && T.isTime(up[2]) ? up[2] : null, parks: f.parks.slice(0, 30).filter(p => p && str(p.name, 80) && str(p.status, 40)).map(p => ({ name: str(p.name, 80), status: str(p.status, 40), note: str(p.note, 200) })) };
  }
  // Only looked up when there is something on today, and not more than every 10 minutes.
  const look = now => { if (!Family.sending() || !today().length || busy || !now && Date.now() - last < EVERY) return busy || Promise.resolve(); last = Date.now();
    return busy = (async () => { try { const f = clean(JSON.parse(await Family.file('fields.json', 'fields'))); if (f) { await Store.set('fields', f); if (!$('layer').firstChild && !Drag.on()) redraw(); } } catch (e) { if (e.code && e.code !== 'offline') console.warn(e.message); } finally { busy = null; } })(); };
  // The park whose own word (not "park" or "sports") is in the place, field or address of the activity.
  const parkOf = o => { const text = ` ${[o.place, o.field, o.notes].join(' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `; return data().parks.find(p => p.name.split('/')[0].toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => w.length > 2 && !WORDS.test(w) && text.includes(` ${w} `))); };
  const closed = p => /clos|cancel/i.test(p.status), line = p => `${p.name}: ${p.status.toUpperCase()}${p.note ? '. ' + p.note : ''}`;
  const rained = o => guard(async () => { const title = Q.title(o); await Store.save('marking ' + title + ' as rained out', Rep.edit(o.ev, o.orig, { status: 'rained' }, 'one', null, newId()).map(put => ({ s: 'events', put }))); redraw(); undoToast(title + ' is marked as rained out.'); });
  function banner() {
    const f = data(), list = Family.sending() ? today() : []; if (!f || !list.length) return null;
    const d = T.today(), page = f.source && h('a.btn.sm.out', { href: f.source, target: '_blank', rel: 'noopener noreferrer' }, 'Open the club\'s page ↗'), when = f.day ? `${f.day === d ? 'today' : T.sayDate(f.day)}${f.time ? ' at ' + T.say(f.time) : ''}` : '', old = Date.now() - f.checked > 3 * 3600000;
    if (!f.ok || old) return h('section.fields', null, h('h2', null, 'Fields'), h('p', null, f.ok ? `The field status was last checked ${f.checked ? sayMade(new Date(f.checked).toISOString()) : 'a while ago'}, so it may be out of date.` : 'The field status could not be read from the club\'s page.'), h('div.row', null, page));
    const fresh = f.day === d, rows = list.map(o => ({ o, p: parkOf(o) })), shut = rows.filter(r => r.p && closed(r.p));
    return h('section.fields' + (fresh && shut.length ? '.shut' : ''), null, h('h2', null, fresh ? 'Fields today' : 'Fields: no update today'),
      rows.map(({ o, p }) => h('div', null, h('p', null, h('b', null, p ? (fresh ? line(p) : 'Last posted, ' + line(p)) : 'No status for this place')), h('p.sub', null, `${Q.title(o)}${o.start ? ', ' + T.say(o.start) : ''}`), Maps.button(o), !p && f.parks.length > 0 && h('p.sub', null, 'Listed: ' + f.parks.map(line).join(', ')))),
      h('p.sub', null, when ? `The club updated it ${when}.` : 'The club gives no update time.'), h('div.row', null, page, fresh && shut.map(({ o }) => h('button.btn.sm', { onclick: () => rained(o) }, rows.length > 1 ? `Mark ${Q.title(o)} as rained out` : 'Mark as rained out'))));
  }
  return { banner, look, clean, start() { look(true); setInterval(() => { if (!document.hidden) look(); }, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); } };
})();
