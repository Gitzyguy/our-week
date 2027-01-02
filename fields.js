'use strict';
// Shows a club's field status on the day of a game or practice. A small job in the family's private repository reads the club's
// public page, because a web page may not read another site by itself. This only reads what that job saved. It never changes the schedule.
const Fields = (() => {
  const EVERY = 10 * 60000, OLD = 30 * 60000, WORDS = /^(park|parks|community|sports?|complex|soccer|center|centre|fields?|the|at|of|and|neighborhood|club|city)$/; let last = 0, busy = null, asking = false, said = '', tried = 0;
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', data = () => State.meta.fields || null, sport = o => { const s = (data() || {}).sport || 'soccer-game'; return o.tile === s || o.tile === Feed.practiceOf(s); };
  const today = () => { const d = T.today(), t = T.now().time; return Q.between(d, d).filter(o => !o.auto && sport(o) && !Q.off(o) && (!o.end || o.end > t)); };
  function clean(f) {
    if (!f || typeof f !== 'object' || !Array.isArray(f.parks)) return null; const up = /^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d))?$/.exec(str(f.updated, 20)), at = Date.parse(f.checked);
    return { sport: /^[\w-]{1,40}$/.test(str(f.sport, 41)) ? f.sport : 'soccer-game', source: /^https:\/\//.test(f.source) ? str(f.source, 300) : '', checked: isNaN(at) ? 0 : at, ok: f.ok === true, day: up && T.isDate(up[1]) ? up[1] : null, time: up && T.isTime(up[2]) ? up[2] : null, parks: f.parks.slice(0, 30).filter(p => p && str(p.name, 80) && str(p.status, 40)).map(p => ({ name: str(p.name, 80), status: str(p.status, 40), note: str(p.note, 200) })) };
  }
  // Only looked up when there is something on today, and not more than every 10 minutes.
  const look = now => { if (!Family.sending() || !today().length || busy || !now && Date.now() - last < EVERY) return busy || Promise.resolve(); last = Date.now();
    return busy = (async () => { try { const f = clean(JSON.parse(await Family.file('fields.json', 'fields'))); if (f) { await Store.set('fields', f); if (!$('layer').firstChild && !Drag.on()) redraw(); auto(); } } catch (e) { if (e.code && e.code !== 'offline') console.warn(e.message); } finally { busy = null; } })(); };
  // "Check now": asks the family's job on GitHub to read the club's page again, then waits for its answer.
  const get = async () => { try { return clean(JSON.parse(await Family.file('fields.json', 'fields'))); } catch (e) { if (e.code === 'missing' || e instanceof SyntaxError) return null; throw e; } }, just = f => !!f && Date.now() - f.checked < 2 * 60000;
  const paint = () => { document.querySelectorAll('.fieldask').forEach(e => e.replaceWith(asker())); document.querySelectorAll('.fieldpanel').forEach(e => e.replaceWith(panel())); };
  // On a game day, and when the Fields page is opened, an old answer is refreshed without a tap. At most once in 30 minutes.
  const auto = () => { const f = data(); if (Family.sending() && !document.hidden && !asking && Date.now() - tried >= OLD && !(f && Date.now() - f.checked < OLD)) refresh(true); };
  async function refresh(quiet) {
    if (asking || !Family.sending()) return; asking = true; tried = Date.now(); said = 'Asking now. This takes up to two minutes.'; paint();
    try {
      const was = await get(); let f = was;
      if (!just(was)) { await Family.poke('check.txt'); f = null; for (let i = 0; i < 24 && !f; i++) { await new Promise(r => setTimeout(r, 5000)); if (!Family.sending()) return; const n = await get().catch(e => { if (e.code === 'offline' || e.code === 'server') return null; throw e; }); if (n && n.checked > (was ? was.checked : 0)) f = n; } }
      if (f) { await Store.set('fields', f); last = Date.now(); said = f.ok ? 'Checked just now.' : ''; } else said = 'GitHub has not answered yet. Try again in a few minutes, or open the club\'s page.';
    } catch (e) { said = e.code ? e.message : 'That did not work. Try again in a few minutes.'; if (!e.code) console.warn(e.message); }
    finally { asking = false; if (quiet === true && !/^Checked/.test(said)) said = ''; paint(); if (!$('layer').firstChild && !Drag.on()) redraw(); else late = true; }
  }
  const asker = () => h('div.fieldask', null, h('button.btn.sm', { disabled: asking, onclick: () => refresh() }, asking ? 'Checking...' : 'Check now'), h('p.sub', { 'aria-live': 'polite' }, said));
  // A few words for the More page.
  const brief = () => { const f = data(); return !Family.sending() || !f || !f.ok ? 'Field pages and links' : `${f.parks.filter(closed).length} of ${f.parks.length} closed${f.day ? ', as of ' + T.sayDate(f.day) : ''}`; };
  // The last known status, on any day (More, Fields).
  function panel() {
    const f = data(); return h('section.fields.fieldpanel', null, h('h2', null, 'Field status'), !f ? h('p', null, 'Not checked yet.') : !f.ok ? h('p', null, 'The club\'s page could not be read.') : [h('ul.parks', null, f.parks.map(p => h('li', null, h('b', null, p.name, p.note && h('span.sub', null, p.note)), h('span.tag' + (closed(p) ? '.shut' : /open/i.test(p.status) ? '.open' : ''), null, p.status.toUpperCase())))), h('p.sub', null, `${f.day ? `The club last updated it ${T.sayDate(f.day)}${f.time ? ' at ' + T.say(f.time) : ''}. ` : ''}Checked ${sayMade(new Date(f.checked).toISOString())}.`)], asker());
  }
  // The park whose own word (not "park" or "sports") is in the place, field or address of the activity.
  const parkOf = o => parkIn([o.place, o.field]) || parkIn([o.notes]), parkIn = list => { const text = ` ${list.join(' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `; return data().parks.find(p => p.name.split('/')[0].toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => w.length > 2 && !WORDS.test(w) && text.includes(` ${w} `))); };
  const closed = p => /clos|cancel/i.test(p.status), line = p => `${p.name}: ${p.status.toUpperCase()}${p.note ? '. ' + p.note : ''}`;
  const rained = o => guard(async () => { const title = Q.title(o); await Store.save('marking ' + title + ' as rained out', Rep.edit(o.ev, o.orig, { status: 'rained' }, 'one', null, newId()).map(put => ({ s: 'events', put }))); redraw(); undoToast(title + ' is marked as rained out.'); });
  function banner() {
    const f = data(), list = Family.sending() ? today() : []; if (!list.length) return null; if (!f) return h('section.fields', null, h('h2', null, 'Fields'), h('p', null, 'The field status has not been checked yet.'), asker());
    const d = T.today(), page = f.source && h('a.btn.sm.out', { href: f.source, target: '_blank', rel: 'noopener noreferrer' }, 'Open the club\'s page ↗'), when = f.day ? `${f.day === d ? 'today' : T.sayDate(f.day)}${f.time ? ' at ' + T.say(f.time) : ''}` : '', old = Date.now() - f.checked > 3 * 3600000;
    if (!f.ok || old) return h('section.fields', null, h('h2', null, 'Fields'), h('p', null, f.ok ? `The field status was last checked ${f.checked ? sayMade(new Date(f.checked).toISOString()) : 'a while ago'}, so it may be out of date.` : 'The field status could not be read from the club\'s page.'), h('div.row', null, page), asker());
    const fresh = f.day === d, rows = list.map(o => ({ o, p: parkOf(o) })), shut = rows.filter(r => r.p && closed(r.p));
    return h('section.fields' + (fresh && shut.length ? '.shut' : ''), null, h('h2', null, fresh ? 'Fields today' : 'Fields: no update today'),
      rows.map(({ o, p }) => h('div', null, h('p', null, h('b', null, p ? (fresh ? line(p) : 'Last posted, ' + line(p)) : 'No status for this place')), h('p.sub', null, `${Q.title(o)}${o.start ? ', ' + T.say(o.start) : ''}`), Maps.button(o), !p && f.parks.length > 0 && h('p.sub', null, 'Listed: ' + f.parks.map(line).join(', ')))),
      h('p.sub', null, when ? `The club updated it ${when}.` : 'The club gives no update time.'), h('div.row', null, page, fresh && shut.map(({ o }) => h('button.btn.sm', { onclick: () => rained(o) }, rows.length > 1 ? `Mark ${Q.title(o)} as rained out` : 'Mark as rained out'))), asker());
  }
  return { banner, panel, brief, auto, look, clean, start() { look(true); setInterval(() => { if (!document.hidden) look(); }, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); } };
})();
