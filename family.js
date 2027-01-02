'use strict';
// Keeps the family's other devices up to date. One device sends. The others only show what it sent.
// The schedule goes to one private GitHub repository, the only outside address this app may talk to, and only after a parent
// turned it on. It is locked on this device first (AES-GCM, with a random lock). Names, places and notes are taken out before that.
// The GitHub key and the lock stay on the family's devices: in "share" below, and in a passphrase-locked file for adding a device.
const Family = (() => {
  const API = 'https://api.github.com/repos/Gitzyguy/our-week-family/', FILE = 'week.bin', ROUNDS = 600000, MINUTE = 60000;
  let branch = 'main', running = null, again = false, timer = 0, notBefore = 0;
  const cfg = () => State.meta.share || null, sending = () => !!cfg() && cfg().role === 'send', following = () => !!cfg() && cfg().role === 'get', kid = () => following() ? cfg().kid || null : null;
  const save = async more => { if (cfg()) await Store.set('share', { ...cfg(), ...more }); };
  const fail = (code, msg) => Object.assign(new Error(msg), { code });
  async function call(key, path, { body, raw } = {}) {
    let r; try { r = await fetch(API + path, { method: body ? 'PUT' : 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + key, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); if (r.ok) return raw ? await r.arrayBuffer() : await r.json(); }
    catch { throw fail('offline', 'There is no internet right now.'); }
    if (r.status === 401) throw fail('key', 'The GitHub key no longer works. It may have run out or been cancelled.');
    if (r.status === 429 || r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(await r.text().catch(() => '')))) throw fail('slow', 'GitHub asked the app to slow down. It will try again in a few minutes.');
    if (r.status === 403) throw fail('readonly', 'This key can only read. Under Repository permissions, set Contents to "Read and write".');
    if (r.status === 404) throw fail('missing', 'This key cannot open our-week-family. Check that the key was made for that repository.');
    if (r.status === 409 || r.status === 422) throw fail('raced', 'Something else was being sent at the same moment.');
    throw fail('server', 'GitHub is having trouble right now.');
  }

  // ---- The lock ----
  const to64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, from64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const bytes = t => new TextEncoder().encode(t), random = n => crypto.getRandomValues(new Uint8Array(n)), lockOk = t => typeof t === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(t);
  const lockKey = t => crypto.subtle.importKey('raw', from64(t), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const shut = async (key, text) => { const iv = random(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(text))), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; };
  const unlock = async (key, u) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12)));
  const hash = async (kind, u) => new Uint8Array(await crypto.subtle.digest(kind, u));
  // The number GitHub will give this file, so a reply lost on the way is not mistaken for another device's update.
  const shaOf = async u => { const head = bytes(`blob ${u.length}\0`), all = new Uint8Array(head.length + u.length); all.set(head); all.set(u, head.length); return [...await hash('SHA-1', all)].map(b => b.toString(16).padStart(2, '0')).join(''); };
  const passKey = async (pass, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, await crypto.subtle.importKey('raw', bytes(pass.trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

  // ---- What is sent ----
  const plainName = n => /^(Child [A-Z]|Adult \d)$/.test(n), esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const words = (data, fn) => { const on = (r, ...ks) => ks.forEach(k => { if (typeof r[k] === 'string' && r[k]) r[k] = fn(r[k]); }); data.events.forEach(e => { on(e, 'title', 'bring'); if (e.rule) Object.values(e.rule.changed).forEach(c => on(c, 'title', 'bring')); }); data.tiles.forEach(t => on(t, 'name')); data.categories.forEach(c => on(c, 'name')); [...data.meta.needs || [], ...data.meta.steps || []].forEach(n => on(n, 'title')); return data; };
  // A copy with no names, places or notes. A name inside a title becomes {{its id}}, and each device puts its own names back.
  function bare() {
    const d = Rep.copy(Store.backup().data), count = { child: 0, adult: 0 }, names = d.people.filter(p => p.name && !plainName(p.name)).sort((a, b) => b.name.length - a.name.length).map(p => [new RegExp(`(^|[^\\p{L}\\p{N}])${esc(p.name)}(?![\\p{L}\\p{N}])`, 'giu'), `$1{{${p.id}}}`]);
    for (const k of KINDS) d[k].sort((a, b) => a.id < b.id ? -1 : 1);
    words(d, s => names.reduce((t, [re, to]) => t.replace(re, to), s));
    d.people.forEach(p => { const n = count[p.role]++; p.name = p.role === 'child' ? 'Child ' + 'ABCDEFGH'[n % 8] : 'Adult ' + (n + 1); p.mark = p.name.slice(-1); });
    // Worked out here, because the notes that may say home or away are not sent.
    d.events.forEach(e => { if (!e.rule && !e.jersey) e.jersey = jerseyOf(e); });
    d.events.forEach(e => { delete e.feed; e.place = e.field = e.notes = ''; if (e.rule) Object.values(e.rule.changed).forEach(c => { delete c.place; delete c.field; delete c.notes; }); });
    d.tiles.forEach(t => { if (t.last) { t.last = { ...t.last }; delete t.last.place; } }); delete d.meta.footer; delete d.meta.teams; delete d.meta.links; return d;
  }
  const named = (data, names) => { data.people.forEach(p => { const n = names.find(x => x.id === p.id); if (n) { p.name = n.name; p.mark = n.mark; } }); return words(data, s => s.replace(/\{\{([\w-]+)\}\}/g, (_, id) => (data.people.find(p => p.id === id) || { name: '' }).name)); };
  const names = () => State.people.map(({ id, name, mark }) => ({ id, name, mark }));
  const there = async key => { const l = await call(key, `contents/?ref=${branch}`), f = Array.isArray(l) && l.find(x => x.name === FILE); return f ? f.sha : ''; };

  // ---- Sending ----
  async function send(how) {
    const force = how === true, c = cfg(), data = JSON.stringify(bare()), print = to64(await hash('SHA-256', bytes(data))); if (!how && print === c.print && !c.trying) { if (c.error) await save({ error: '', code: '' }); return false; }
    const now = await there(c.key); if (how === 'check' && print === c.print && now && now === c.rev) { await save({ error: '', code: '' }); return false; }
    if (now && now !== c.rev && now !== c.trying && !force) throw fail('newer', 'Another phone has sent a schedule since this one did.');
    const box = await shut(await lockKey(c.lock), JSON.stringify({ app: 'our-week', kind: 'backup', version: DATA_V, made: new Date().toISOString(), data: JSON.parse(data) })), sha = await shaOf(box); await save({ ...(now ? { rev: now } : {}), trying: sha });
    const r = await call(c.key, 'contents/' + FILE, { body: { message: 'Update', content: to64(box), branch, ...(now ? { sha: now } : {}) } });
    await save({ rev: r.content.sha, trying: '', print, at: Date.now(), error: '' }); return true;
  }

  // ---- Following ----
  async function fetchAt(at, sha) {
    const u = new Uint8Array(await call(at.key, `git/blobs/${sha}`, { raw: true })); let text; try { text = await unlock(await lockKey(at.lock), u); } catch { throw fail('lock', 'This device was set up for an earlier schedule. Add it again from the phone that sends.'); }
    return Files.read(text);
  }
  // Practices, games and outings in the next seven days, compared with what this device showed before.
  const coming = k => { const d = T.today(); return Q.between(d, T.add(d, 6), k).filter(o => !o.auto && Q.tile(o.tile).big); };
  function changes(was, now) {
    const out = [], left = [...now], today = T.today(), day = d => d === today ? 'today' : d === T.add(today, 1) ? 'tomorrow' : 'on ' + T.sayDay(d), at = o => o.start ? ' at ' + T.say(o.start) : '', take = fn => { const i = left.findIndex(fn); return i < 0 ? null : left.splice(i, 1)[0]; };
    const pairs = was.map(o => [o, take(n => n.key === o.key)]).map(([o, n]) => [o, n || take(x => x.tile === o.tile && x.date === o.date)]);
    for (const [o, n] of pairs) { const t = Q.title(n || o); if (!n) { if (!Q.off(o) && o.date >= today) out.push(`${t} ${day(o.date)} was taken off.`); } else if (Q.off(n) && !Q.off(o)) out.push(`${t} ${day(n.date)} is ${n.status === 'rained' ? 'rained out' : 'cancelled'}.`); else if (!Q.off(n) && Q.off(o)) out.push(`${t} is back on ${day(n.date)}${at(n)}.`); else if (n.date !== o.date) out.push(`${t} moved to ${day(n.date).replace(/^on /, '')}${at(n)}.`); else if (n.start !== o.start && n.start) out.push(`${t} ${day(n.date)} is now${at(n)}.`); else if (wears(n) && n.jersey !== o.jersey) out.push(`${t} ${day(n.date)}: ${wears(n).toLowerCase()}.`); }
    left.filter(n => !Q.off(n)).forEach(n => out.push(`New: ${Q.title(n)} ${day(n.date)}${at(n)}.`)); return out;
  }
  async function look() {
    const c = cfg(), now = await there(c.key); if (!now || now === c.rev) { if (c.error || !c.seen || Date.now() - c.seen > 5 * MINUTE) await save({ error: '', seen: Date.now() }); return false; }
    const f = await fetchAt(c, now); if (!following() || cfg().lock !== c.lock) return false;
    let was = null; try { was = coming(c.kid); } catch (e) { console.warn(e); } await Store.follow({ ...f, data: named(f.data, names()) }); const list = was ? changes(was, coming(c.kid)) : [];
    if (list.length) { const old = State.meta.news; await Store.set('news', { d: T.today(), list: [...new Set([...list, ...(old && old.d === T.today() ? old.list : [])])].slice(0, 6) }); }
    await save({ rev: now, at: Date.now(), seen: Date.now(), error: '' }); return true;
  }

  // One thing at a time. Gives back what went wrong, or ''. The schedule on the device keeps working either way.
  function run(force) {
    if (!cfg()) return Promise.resolve(''); if (running) { again = true; return running; }
    return running = (async () => {
      try { const did = sending() ? await send(force) : await look(); notBefore = 0; if (did && following()) fresh(); return ''; }
      catch (e) { if (e.code !== 'offline') { if (!e.code) console.warn(e); notBefore = Date.now() + (e.code === 'raced' ? 0 : 10 * MINUTE); if (cfg() && cfg().error !== e.message) { await save({ error: e.message, code: e.code || '' }).catch(() => {}); fresh(); } } return e.message; }
      finally { running = null; if (again) { again = false; touched(); } }
    })();
  }
  const quiet = () => !$('layer').firstChild && !Drag.on(), fresh = () => { if (quiet()) redraw(); else late = true; };
  // Called after every saved change. Waits a moment, so a few quick changes go out together.
  function touched() { if (!sending()) return; clearTimeout(timer); timer = setTimeout(() => { if (Date.now() >= notBefore) run(); }, 1500); }

  // ---- Setting up ----
  const keyOk = k => /^github_pat_\w{20,}$/.test(k);
  const wait = (box, on) => box.querySelectorAll('button,input').forEach(b => b.disabled = on);
  // Runs a step from a sheet, and shows what went wrong inside that sheet.
  const step = (err, fn) => once(async () => { const box = err.closest('.sheet'); err.textContent = ''; wait(box, true); try { await fn(); } catch (e) { if (!e.code) console.warn(e); err.textContent = e.message; } finally { wait(box, false); } });
  function turnOn() {
    let key = ''; const err = h('p.err', { role: 'alert' }), c = cfg();
    const go = async force => {
      key = key.trim(); if (!keyOk(key)) throw fail('form', 'That is not a full key. It starts with github_pat_');
      const now = await there(key); if (now && !force && !(c && (now === c.rev || now === c.trying))) return ask('Replace what is online?', 'Another phone has sent a schedule before. If you go on, this phone\'s schedule takes its place, and iPads that were added from the other phone must be added again.', [['Use this phone\'s schedule', () => begin(true), 'main'], ['Cancel', null, 'quiet']]);
      await begin(!!now);
    };
    const begin = async () => { const was = cfg(); await Store.set('share', { role: 'send', key, lock: was && was.lock || random32(), rev: '', print: '' }); let bad; if (running) await running; bad = await run(true); if (bad) { await Store.set('share', was); throw fail('send', bad); } closeSheet(); redraw(); sheet('Automatic updates are on', [h('p.done', null, h('span', { 'aria-hidden': 'true' }, '✓'), h('span', null, 'Your schedule was sent')), h('p', null, 'From now on this phone sends each change by itself. Now add each iPad.')], [h('div.stack', null, h('button.btn.main', { onclick: addDevice }, 'Add an iPad or phone'), h('button.btn.quiet', { onclick: closeSheet }, 'Later'))]); };
    const box = h('button.btn.main', {}, 'Turn it on'); sheet(c ? 'Use a new key' : 'Update the iPads automatically', [h('p', null, 'This phone sends a locked copy of the schedule to your private GitHub storage. The iPads pick it up by themselves. GitHub cannot read it.'), h('p', null, 'Names, places and notes are not sent. Titles and what to bring are sent, locked.'), field('GitHub key', input('password', '', v => key = v, { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'github_pat_...' })), c && h('p', null, 'The iPads use the same key, so after this, add each one again: save a new file here, then on the iPad tap "Open a new file from the phone" under Family devices.')], [err, box]); box.onclick = step(err, () => go(false));
  }
  const random32 = () => to64(random(32));
  const code = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', out = []; while (out.length < 16) { const n = random(1)[0]; if (n < 248) out.push(A[n % 31]); } return out.join('').replace(/(.{4})(?=.)/g, '$1-'); };
  // The file holds the GitHub key, the lock and the names, all behind the passphrase.
  async function joinFile(pass) { const salt = random(16), c = cfg(), box = await shut(await passKey(pass, salt), JSON.stringify({ key: c.key, lock: c.lock, names: names() })); return JSON.stringify({ app: 'our-week', kind: 'join', version: 1, salt: to64(salt), box: to64(box) }); }
  function addDevice() {
    let pass = code(); const err = h('p.err', { role: 'alert' }), go = h('button.btn.main', {}, 'Send the file'), keep = h('button.btn', {}, 'Save the file');
    const made = fn => step(err, async () => { if (pass.trim().length < 12) throw fail('form', 'Use at least 12 characters.'); await fn(await joinFile(pass), 'our-week-add-device'); });
    sheet('Add an iPad or phone', [h('ol.steps', null, h('li', null, 'Write down this passphrase, or make your own.'), h('li', null, 'Send the file to the other device.'), h('li', null, 'There, open Our Week from the Home Screen, tap "Open a file", and type the passphrase.')), field('Passphrase', input('text', pass, v => pass = v, { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })), h('p.sub', null, 'The same file works for every iPad. Do not send the passphrase together with the file. Delete the file when you are done.')], [err, h('div.stack', null, go, keep)]);
    go.onclick = made((t, n) => Backup.give(t, n)); keep.onclick = made(async (t, n) => { Backup.keep(t, n); toast('Saved to your downloads.'); });
  }
  function join(f) {
    let pass = ''; const err = h('p.err', { role: 'alert' }), go = h('button.btn.main', {}, 'Open it');
    sheet('Add this device', [install(), h('p', null, 'This device will show the family schedule and keep itself up to date. Changes are made on the phone that sends.'), field('Passphrase', input('text', '', v => pass = v, { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }))], [err, go]);
    go.onclick = step(err, async () => {
      let at; try { at = JSON.parse(await unlock(await passKey(pass, from64(f.salt)), from64(f.box))); } catch { throw fail('pass', 'That passphrase does not open this file. Check it and try again.'); }
      if (!at || !keyOk(at.key) || !lockOk(at.lock) || !Array.isArray(at.names)) throw fail('bad', 'This file is damaged. Make a new one on the phone that sends.');
      const list = at.names.filter(n => n && typeof n.id === 'string' && typeof n.name === 'string' && typeof n.mark === 'string').map(n => ({ id: n.id, name: n.name.slice(0, 40), mark: n.mark.slice(0, 3) })), rev = await there(at.key); if (!rev) throw fail('none', 'Nothing has been sent yet. Open the app on the phone that sends, then try again.');
      const got = await fetchAt(at, rev); got.data = named(got.data, list); whose(got, at, rev);
    });
  }
  function whose(got, at, rev) {
    const kids = got.data.people.filter(p => p.role === 'child'), had = State.events.length > 0, start = k => guard(async () => { await Store.restore(got); await Store.set('share', { role: 'get', key: at.key, lock: at.lock, kid: k, rev, at: Date.now(), seen: Date.now() }); closeSheet(); window.home(); toast('This device is ready. It keeps itself up to date.'); });
    sheet('Who is this device for?', [had && h('p.warn', null, 'This replaces the schedule on this device.'), h('div.stack', null, kids.map(k => h('button.btn.main', { onclick: once(() => start(k.id)) }, k.name)), h('button.btn', { onclick: once(() => start(null)) }, 'The whole family (view only)')), h('p.sub', null, 'A child sees big pictures and only this part of the day. You can change this later.')]);
  }
  const ago = ms => ms ? sayMade(new Date(ms).toISOString()) : 'not yet';
  const check = once(async () => { toast('Checking...'); notBefore = 0; const bad = await run(sending() ? 'check' : undefined); redraw(); toast(bad || (sending() ? 'The newest schedule is online.' : 'This device is up to date.')); });
  const stop = () => ask(sending() ? 'Stop sending?' : 'Stop following?', sending() ? 'The iPads keep the last schedule they got, and no longer update. To close access fully, also delete the key on GitHub.' : 'The schedule stays here, and can be changed by hand on this device.', [['Stop', async () => { await Store.set('share', null); await Store.set('news', null); window.home(); }, 'danger'], ['Cancel', null, 'quiet']]);
  const line = (t, fn, sub) => menuLine(/^Stop/.test(t) ? '✋' : /^Check/.test(t) ? '🔄' : /^Use a new|^Open/.test(t) ? '🔑' : /names/.test(t) ? '✏️' : /^Who/.test(t) ? '👤' : '📲', 'blue', t, fn, sub);
  const trouble = () => cfg() && cfg().error ? h('p.warn', null, (sending() ? 'The iPads are not getting changes. ' : 'This device is not getting changes. ') + cfg().error) : stale() ? h('p.warn', null, `This schedule may be old. It was last checked ${ago(cfg().seen)}.`) : null;
  // A device that follows and has not reached the schedule for a day, or whose key has stopped working.
  const stale = () => following() && (Date.now() - (cfg().seen || cfg().at || 0) > 864e5 || !!cfg().error && ['key', 'missing', 'lock', 'readonly'].includes(cfg().code));
  const kidStale = () => stale() ? h('p.warn', null, `Ask a grown-up to check this iPad. It has not been updated since ${ago(cfg().seen || cfg().at)}.`) : null;
  // On an iPad, Safari and the Home Screen icon each keep their own data, so setting it up in Safari leaves the icon empty.
  const install = () => navigator.standalone === false ? h('div.warn', null, h('p', null, h('b', null, 'Put Our Week on the Home Screen first.')), h('p', null, 'Tap Share, then "Add to Home Screen", and open it from there. What you set up in Safari does not carry over.')) : null;
  // The part of the More page about the other devices.
  const panel = () => h('section.panel', null, h('h2', null, 'Family devices'), trouble(), !cfg() ? line('Update the iPads automatically', turnOn, 'Each change on this phone shows up there') : sending() ? [h('p.sub', null, 'Last sent: ' + ago(cfg().at)), cfg().code === 'newer' && cfg().error ? line('Send this phone\'s schedule instead', () => ask('Replace what is online?', 'This phone\'s schedule takes the place of the other one.', [['Replace it', async () => { const bad = await run(true); redraw(); toast(bad || 'Sent.'); }, 'main'], ['Cancel', null, 'quiet']])) : null, line('Add an iPad or phone', addDevice), line('Check now', check), line('Use a new key', turnOn), line('Stop sending', stop)] : [h('p.sub', null, `Schedule from ${ago(cfg().at)}. Last checked ${ago(cfg().seen)}.`), line('Check for changes now', check), line('Who this device is for', switchKid, kid() ? Q.person(kid()).name : 'The whole family'), line('Change names', () => Settings.names(), 'Only on this device'), line('Open a new file from the phone', Backup.open, 'After the GitHub key was changed'), line('Stop following', stop)]);
  const switchKid = () => ask('Who is this device for?', '', [...Q.kids().map(k => [k.name, async () => { await save({ kid: k.id }); window.home(); }]), ['The whole family (view only)', async () => { await save({ kid: null }); window.home(); }]]);
  return {
    // A plain file another job left in the same repository.
    // Changes one small file there. The family's own job on GitHub starts when it changes. Nothing about the family is in it.
    poke: async name => { const go = async () => { const l = await call(cfg().key, `contents/?ref=${branch}`), f = Array.isArray(l) && l.find(x => x.name === name); await call(cfg().key, 'contents/' + name, { body: { message: 'Check the fields', content: to64(bytes(new Date().toISOString() + '\n')), branch, ...(f ? { sha: f.sha } : {}) } }); }; try { await go(); } catch (e) { if (e.code !== 'raced') throw e; await go(); } },
    file: async (name, from) => new TextDecoder().decode(await call(cfg().key, `contents/${name}?ref=${from}`, { raw: true })),
    sending, following, kid, touched, panel, trouble, stale, kidStale, install, join, run, names, bare, test: b => { branch = b; },
    start() {
      const tick = now => { if (!cfg() || document.hidden || !now && Date.now() < notBefore) return; run(); }; tick(true); setInterval(() => tick(false), MINUTE);
      // On the way out, a change that is still waiting goes now.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(true); else if (sending()) { clearTimeout(timer); run(); } }); addEventListener('online', () => tick(true));
    },
  };
})();
