'use strict';
// Everything is kept in this device's own storage (IndexedDB). Only family.js can send it, and only once a parent turned that on.
const DATA_V = 3;
// MIGRATE[n] takes a whole data set from version n to n + 1. Used for this device and for older backup files.
const MIGRATE = {
  // 2: the daily routine is planned by the app. It stays off on devices that had a schedule, until someone turns it on.
  1: d => { const { templates, ...meta } = d.meta || {}; return { ...d, meta: { ...meta, needs: STARTER.needs, school: STARTER.school, pins: [], auto: false } }; },
  // 3: Movies, and the kinds of screen time, join the activities. Each goes next to a related one.
  2: d => { const have = new Set(d.tiles.map(t => t.id)), near = { movies: 'outing' }, add = STARTER.tiles.filter(t => ['movies', 'show', 'video-games', 'tablet'].includes(t.id) && !have.has(t.id)).map(t => ({ ...t, order: (d.tiles.find(x => x.id === (near[t.id] || 'screen')) || t).order })); return { ...d, tiles: [...d.tiles, ...add] }; },
};
const SCREENS = ['screen', 'show', 'video-games', 'tablet']; // all of these share one limit
const KINDS = ['people', 'categories', 'tiles', 'events'];
const DEVICE_ONLY = ['version', 'lastBackup', 'loaded', 'routine', 'moved', 'share', 'ticks', 'news', 'fields', 'maps', 'mapsAt', 'sizes', 'ended', 'backupAsk']; // settings that belong to one device, never in a backup
const State = { people: [], categories: [], tiles: [], events: [], meta: {} };
const newId = () => { const a = crypto.getRandomValues(new Uint32Array(3)); return 'e' + [...a].map(n => n.toString(36)).join(''); };
const Store = (() => {
  let db; const undo = [], ALL = [...KINDS, 'meta', 'copies'];
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('our-week') : null;
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('our-week', 1);
    r.onupgradeneeded = () => { const d = r.result; KINDS.forEach(k => d.createObjectStore(k, { keyPath: 'id' })); d.createObjectStore('meta', { keyPath: 'k' }); d.createObjectStore('copies', { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => no(r.error);
  });
  // An iPad can drop the link to its storage in the background. Open it again and try once more.
  const sure = async fn => { try { return await fn(); } catch (e) { if (!e || !(e.name === 'InvalidStateError' || /connection|closing/i.test(e.message || ''))) throw e; db = await open(); return fn(); } };
  const read = (s, key) => sure(() => new Promise((ok, no) => { const o = db.transaction(s).objectStore(s), r = key === undefined ? o.getAll() : o.get(key); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  // All of it is saved, or none of it.
  const write = fn => sure(() => new Promise((ok, no) => {
    const t = db.transaction(ALL, 'readwrite'); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('That did not save. Please try again.'));
    try { fn(n => t.objectStore(n)); } catch (e) { t.abort(); no(e); }
  }));
  const load = async () => { for (const k of KINDS) State[k] = await read(k); State.meta = Object.fromEntries((await read('meta')).map(m => [m.k, m.v])); };
  const fill = (o, data) => { for (const k of KINDS) { o(k).clear(); data[k].forEach(r => o(k).put(r)); } const keep = Object.entries(State.meta).filter(([k]) => DEVICE_ONLY.includes(k)); o('meta').clear(); for (const [k, v] of [...keep, ...Object.entries(data.meta), ['version', DATA_V]]) o('meta').put({ k, v }); };
  const pack = () => ({ ...Object.fromEntries(KINDS.map(k => [k, State[k]])), meta: Object.fromEntries(Object.entries(State.meta).filter(([k]) => !DEVICE_ONLY.includes(k))) });
  const upgrade = (data, v) => { while (v < DATA_V) { if (!MIGRATE[v]) throw new Error('This data is from a version the app no longer knows.'); data = MIGRATE[v](data); v++; } return data; };
  const tell = () => chan && chan.postMessage('changed');
  const apply = async steps => {
    await write(o => steps.forEach(c => c.put ? o(c.s).put(c.put) : o(c.s).delete(c.del)));
    for (const c of steps) {
      if (c.s === 'meta') { if (c.put) State.meta[c.put.k] = c.put.v; else delete State.meta[c.del]; continue; }
      const id = c.put ? c.put.id : c.del, i = State[c.s].findIndex(r => r.id === id);
      if (c.put) i < 0 ? State[c.s].push(c.put) : State[c.s][i] = c.put; else if (i >= 0) State[c.s].splice(i, 1);
    }
    tell(); if (steps.some(c => c.s !== 'meta' || !DEVICE_ONLY.includes(c.put ? c.put.k : c.del))) Family.touched();
  };
  const back = c => { const id = c.put ? c.put.id ?? c.put.k : c.del; if (c.s === 'meta') return id in State.meta ? { s: 'meta', put: { k: id, v: State.meta[id] } } : { s: 'meta', del: id }; const was = State[c.s].find(r => r.id === id); return was ? { s: c.s, put: was } : { s: c.s, del: id }; };
  return {
    async init() {
      db = await open(); await load();
      if (!State.meta.version) { await write(o => fill(o, { people: STARTER.people, categories: STARTER.categories, tiles: STARTER.tiles, events: [], meta: { needs: STARTER.needs, school: STARTER.school, pins: [], auto: true } })); await load(); }
      else if (State.meta.version > DATA_V) throw new Error('newer');
      else if (State.meta.version < DATA_V) { const old = pack(), v = State.meta.version, next = upgrade(Rep.copy(old), v); await write(o => { o('copies').put({ id: 'before-update', v, made: Date.now(), data: old }); fill(o, next); }); await load(); }
      if (chan) chan.onmessage = async () => { await load(); undo.length = 0; if (window.redraw && !document.querySelector('.sheet')) redraw(); };
    },
    // steps: [{ s: 'events', put: record } or { s: 'events', del: id }]. "label" is what the undo button takes back.
    async save(label, steps) { if (Family.following()) throw new Error('This device only shows the schedule. Change it on the phone that sends.'); const before = steps.map(back).reverse(); await apply(steps); if (label) { undo.push({ label, before }); if (undo.length > 20) undo.shift(); } },
    canUndo: () => undo.length ? undo[undo.length - 1].label : null,
    async undo() { const u = undo.pop(); if (!u) return null; try { await apply(u.before); } catch (e) { undo.push(u); throw e; } return u.label; },
    names: steps => apply(steps.filter(c => c.s === 'people' && c.put)),
    set: (k, v) => apply([{ s: 'meta', put: { k, v } }]),
    backup: () => ({ app: 'our-week', kind: 'backup', version: DATA_V, made: new Date().toISOString(), data: pack() }),
    upgrade,
    // Replaces everything, after keeping one copy of what was here.
    async restore(file) { const old = pack(); await write(o => { o('copies').put({ id: 'before-restore', v: DATA_V, made: Date.now(), data: old }); fill(o, file.data); o('meta').put({ k: 'loaded', v: file.made }); }); undo.length = 0; await load(); tell(); Family.touched(); },
    // What the sending phone sent. The one kept copy is left alone, so it still holds what was here before.
    async follow(file) { await write(o => { fill(o, file.data); o('meta').put({ k: 'loaded', v: file.made }); }); undo.length = 0; await load(); tell(); },
    async previous() { return read('copies', 'before-restore'); },
    async goBack() { const c = await read('copies', 'before-restore'); if (!c) return; const now = pack(), old = upgrade(c.data, c.v); await write(o => { o('copies').put({ id: 'before-restore', v: DATA_V, made: Date.now(), data: now }); fill(o, old); o('meta').delete('loaded'); }); undo.length = 0; await load(); tell(); Family.touched(); },
  };
})();
// Reads a backup or setup file. The file is not trusted: every field is checked and anything unknown is dropped.
const Files = (() => {
  const ID = /^[a-z0-9][\w-]{0,59}$/i, str = (v, n = 200) => typeof v === 'string' ? v.slice(0, n) : '', int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max ? v : 0, time = t => T.isTime(t) ? t : null;
  const arr = v => Array.isArray(v) ? v.slice(0, 5000) : [], pick = (v, list, or) => list.includes(v) ? v : or, ids = v => arr(v).filter(x => typeof x === 'string' && ID.test(x)), days = v => [...new Set(arr(v).filter(n => Number.isInteger(n) && n >= 0 && n < 7))];
  const STATUS = ['on', 'changed', 'cancelled', 'rained'];
  const FIELD = {
    tile: v => ID.test(v) ? v : 'note', title: str, who: ids, start: time, end: time, place: str, field: v => str(v, 60), notes: v => str(v, 2000), bring: v => str(v, 500),
    drive: v => int(v, 600), early: v => int(v, 240), driver: v => typeof v === 'string' && ID.test(v) ? v : '', status: v => pick(v, STATUS, 'on'), school: v => v === true, along: v => v === true, screens: v => v === true, jersey: v => pick(v, ['white', 'color'], ''), date: v => T.isDate(v) ? v : undefined };
  const feed = q => ({ id: str(q.id, 120), team: str(q.team), kind: pick(q.kind, ['game', 'practice', 'event'], 'event'), date: T.isDate(q.date) ? q.date : null, start: time(q.start), end: time(q.end), early: int(q.early, 240), place: str(q.place), field: str(q.field, 60), title: str(q.title), notes: str(q.notes, 2000), off: q.off === true, ...(q.mine === true ? { mine: true } : {}), ...(typeof q.hid === 'string' && ID.test(q.hid) && T.isDate(q.hidOn) ? { hid: q.hid, hidOn: q.hidOn } : {}) });
  const fields = (r, all) => { const o = {}; for (const [k, f] of Object.entries(FIELD)) if (k !== 'date' && (all || Object.hasOwn(r, k))) o[k] = f(r[k]); if (Object.hasOwn(r, 'date') && FIELD.date(r.date)) o.date = r.date; if (r.side === 'home' || r.side === 'away') o.side = r.side; return o; };
  const good = { // each gives a clean record, or null if it makes no sense
    people: r => ({ id: r.id, name: str(r.name, 40) || 'No name', role: pick(r.role, ['child', 'adult'], 'child'), mark: str(r.mark, 3), wake: time(r.wake), out: time(r.out), extra: int(r.extra, 240) }),
    categories: r => ({ id: r.id, name: str(r.name, 40) || 'No name', color: pick(r.color, COLORS, 'grey'), order: int(r.order, 9999), hidden: r.hidden === true }),
    tiles: r => { const l = r.last && typeof r.last === 'object' ? r.last : {}, last = {}; if (int(l.len, 1440)) last.len = l.len; if (time(l.start)) last.start = l.start; if (ids(l.who).length) last.who = ids(l.who); for (const k of ['place', 'driver']) if (str(l[k])) last[k] = str(l[k]); for (const k of ['drive', 'early']) if (int(l[k], 600)) last[k] = l[k];
      return { id: r.id, cat: ID.test(r.cat) ? r.cat : 'other', name: str(r.name, 40) || 'No name', icon: str(r.icon, 12), color: pick(r.color, COLORS, null), order: int(r.order, 9999), hidden: r.hidden === true, big: r.big === true, active: r.active === true, kind: pick(r.kind, ['game', 'sport', 'screen', 'closed', 'free', 'movie', 'plain'], 'plain'), allDay: r.allDay === true, last }; },
    events: r => {
      const e = { id: r.id, ...fields(r, true), zone: ZONE }; if (r.from_template && ID.test(r.from_template)) e.from_template = r.from_template; if (r.feed && typeof r.feed === 'object' && str(r.feed.id) && !r.rule) e.feed = feed(r.feed);
      if (!e.start || !e.end || e.end <= e.start) e.start = e.end = null;
      if (!r.rule) return e.date ? e : null;
      const q = r.rule; delete e.date; if (typeof q !== 'object' || !T.isDate(q.from) || !T.isDate(q.until) || !days(q.days).length || T.diff(q.from, q.until) > 7400) return null;
      e.rule = { days: days(q.days), from: q.from, until: q.until, skip: arr(q.skip).filter(T.isDate), changed: {} };
      for (const [d, c] of Object.entries(q.changed && typeof q.changed === 'object' ? q.changed : {})) if (T.isDate(d) && c && typeof c === 'object') e.rule.changed[d] = fields(c);
      return e; } };
  const needs = v => arr(v).filter(n => n && ID.test(n.id)).map(n => ({ id: n.id, tile: FIELD.tile(n.tile), title: str(n.title, 80) || 'Activity', min: int(n.min, 600) || 15, short: Math.min(int(n.short, 600) || int(n.min, 600) || 15, int(n.min, 600) || 15), days: days(n.days), brk: n.brk === true, per: pick(n.per, ['each', 'together', 'solo'], 'each'), on: n.on !== false, at: time(n.at) }));
  const pins = v => arr(v).filter(p => p && ID.test(p.n) && ID.test(p.k) && (T.isDate(p.d) || Number.isInteger(p.w) && p.w >= 0 && p.w < 7)).map(p => ({ n: p.n, k: p.k, ...(T.isDate(p.d) ? { d: p.d } : { w: p.w }), s: time(p.s) }));
  const picks = v => arr(v).filter(p => p && ID.test(p.k) && T.isDate(p.d) && SCREENS.includes(p.t)).map(p => ({ k: p.k, d: p.d, t: p.t }));
  const teams = v => arr(v).slice(0, 60).filter(t => t && str(t.key) && ID.test(t.tile) && ids(t.who).length).map(t => ({ key: str(t.key), name: str(t.name), who: ids(t.who), tile: t.tile }));
  const links = v => arr(v).slice(0, 40).filter(l => l && ID.test(l.id) && str(l.name) && /^https:\/\//i.test(str(l.url, 500))).map(l => ({ id: l.id, name: str(l.name, 40), url: str(l.url, 500), sport: ID.test(l.sport) ? l.sport : '', place: str(l.place, 80) }));
  const steps = v => arr(v).slice(0, 60).filter(s => s && ID.test(s.id)).map(s => ({ id: s.id, title: str(s.title, 80) || 'Step', icon: str(s.icon, 12) || '⭐', when: pick(s.when, ['morning', 'night'], 'morning'), school: s.school === true, on: s.on !== false }));
  const school = q => { q = q && typeof q === 'object' ? q : {}; const s = STARTER.school; return { start: time(q.start) || s.start, end: time(q.end) || s.end, home: time(q.home) || s.home, last: T.isDate(q.last) ? q.last : null, next: T.isDate(q.next) ? q.next : null }; };
  return {
    read(text) {
      let f; try { f = JSON.parse(text); } catch { throw new Error('That is not an Our Week file.'); }
      if (!f || f.app !== 'our-week' || !['backup', 'setup', 'join'].includes(f.kind)) throw new Error('That is not an Our Week file.');
      if (f.kind === 'join') { const b64 = t => typeof t === 'string' && t.length < 20000 && /^[A-Za-z0-9+/]+=*$/.test(t); if (f.version !== 1 || !b64(f.salt) || !b64(f.box)) throw new Error('That file is damaged, or from a newer version of the app.'); return { kind: 'join', salt: f.salt, box: f.box }; }
      if (!Number.isInteger(f.version) || f.version > DATA_V) throw new Error('That file is from a newer version of the app. Update this device first, then try again.');
      if (f.kind === 'setup' && f.version < 2) throw new Error('That is an older setup file. Please use the newest one.');
      if (f.kind === 'setup') return { kind: 'setup', people: arr(f.people).filter(p => p && ID.test(p.id)).map(p => ({ id: p.id, wake: time(p.wake), out: time(p.out), extra: int(p.extra, 240) })), needs: needs(f.needs), school: school(f.school), events: arr(f.events).map(r => r && typeof r === 'object' ? good.events({ ...r, id: newId() }) : null).filter(Boolean), noSchool: arr(f.noSchool).filter(d => d && T.isDate(d.date)).map(d => ({ date: d.date, title: str(d.title, 80) })), footer: str(f.footer, 300) };
      const src = Store.upgrade(f.data, f.version), data = { meta: {} }; let bad = 0;
      if (!src || !KINDS.every(k => Array.isArray(src[k]))) throw new Error('That backup is damaged, so nothing was changed.');
      for (const k of KINDS) { const seen = new Set(); data[k] = []; for (const r of src[k]) { const c = r && typeof r === 'object' && ID.test(r.id) && !seen.has(r.id) ? good[k](r) : null; if (c) { seen.add(c.id); data[k].push(c); } else bad++; } }
      if (!data.people.length || !data.tiles.length || !data.categories.length) throw new Error('That backup is damaged, so nothing was changed.');
      const m = src.meta || {}; data.meta = { needs: needs(m.needs), school: school(m.school), pins: pins(m.pins), ...(picks(m.picks).length ? { picks: picks(m.picks) } : {}), ...(Array.isArray(m.steps) ? { steps: steps(m.steps) } : {}), ...(teams(m.teams).length ? { teams: teams(m.teams) } : {}), ...(links(m.links).length ? { links: links(m.links) } : {}), auto: m.auto === true, ...(str(m.footer) ? { footer: str(m.footer, 300) } : {}), ...(T.isDate(m.until) ? { until: m.until } : {}), ...(m.homeJersey === 'color' ? { homeJersey: 'color' } : {}) };
      return { kind: 'backup', made: isNaN(Date.parse(f.made)) ? new Date().toISOString() : f.made, data, bad };
    },
  };
})();
// Questions the screens ask about the saved data.
const Q = {
  tile: id => State.tiles.find(t => t.id === id) || { id, name: 'Activity', icon: '📌', last: {}, kind: 'plain', cat: 'other' },
  person: id => State.people.find(p => p.id === id), kids: () => State.people.filter(p => p.role === 'child'), adults: () => State.people.filter(p => p.role === 'adult'),
  color: t => t.color || (State.categories.find(c => c.id === t.cat) || {}).color || 'grey',
  title: o => o.title || (o.tile === 'note' && (o.notes || '').trim().split('\n')[0].slice(0, 80)) || Q.tile(o.tile).name, off: o => o.status === 'cancelled' || o.status === 'rained',
  who: o => o.who.includes('family') ? 'Family' : o.who.map(id => (Q.person(id) || {}).name).filter(Boolean).join(' and '),
  cats: () => [...State.categories].sort((a, b) => a.order - b.order), tilesIn: cat => State.tiles.filter(t => t.cat === cat).sort((a, b) => a.order - b.order),
  // No classes at all: after the last day of school, and before the next first day.
  out(d) { const s = State.meta.school || {}; return !!s.last && d > s.last && !(s.next && s.next > s.last && d >= s.next); },
  // The children with a "No school" entry that day, out of a list of activities.
  home: (all, d) => { const shut = all.filter(o => o.date === d && Q.tile(o.tile).kind === 'closed' && !Q.off(o)); return Q.kids().map(k => k.id).filter(k => shut.some(o => o.who.includes(k) || o.who.includes('family'))); },
  // Something for school days only is off when everyone it is for has no school.
  meets: (o, home) => { if (!o.school) return true; const who = o.who.includes('family') ? Q.kids().map(k => k.id) : o.who; return !Q.out(o.date) && !(who.length && who.every(k => home.includes(k))); },
  // Everything on these days. School-day routine is left out for a child with no school.
  between(from, to, kid) {
    const all = Rep.list(State.events, from, to), at = {}, home = d => at[d] ||= Q.home(all, d);
    const live = all.filter(o => Q.meets(o, home(o.date)));
    if (State.meta.auto) { for (let d = from; d <= to; d = T.add(d, 1)) live.push(...Plan.day(d, live.filter(o => o.date === d && !o.auto), home(d)).items); live.sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '') || (a.end || '').localeCompare(b.end || '') || a.key.localeCompare(b.key)); }
    return live.filter(o => (!kid || o.who.includes(kid) || o.who.includes('family')));
  },
  leave(o) { const n = (o.drive || 0) + (o.early || 0); return o.start && n ? T.shift(o.date, o.start, -n, o.zone) : null; },
};
