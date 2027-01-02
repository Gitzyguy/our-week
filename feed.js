'use strict';
// Reads a team calendar file (.ics), such as the one TeamSnap makes. Opening a newer file compares it with what is here.
// Each saved item remembers what the file last said ("feed"), so a change by the team is told apart from a change by hand.
// The file is not trusted. Its text is only ever shown as plain text, and nothing is saved before Save is tapped.
const Feed = (() => {
  const SPORTS = [['soccer-game', 'soccer-practice', '⚽ Soccer'], ['basketball-game', 'basketball-practice', '🏀 Basketball'], ['tumbling', 'tumbling', '🤸 Tumbling'], ['other-sport', 'other-sport', '🏅 Other sport']], practiceOf = t => (SPORTS.find(s => s[0] === t) || [, t])[1];
  const is = text => /^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text), clean = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').replace(/[ \t]+/g, ' ').trim(), key = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function when(line, zone) {
    const m = /^([^:]*):(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z?))?/.exec(line || ''); if (!m) return null; const date = `${m[2]}-${m[3]}-${m[4]}`; if (!T.isDate(date)) return null; if (!m[5]) return { date, time: null };
    const time = `${m[5]}:${m[6]}`; if (!T.isTime(time)) return null; const tz = m[7] ? 'UTC' : (/TZID="?([^";:]+)/i.exec(m[1]) || [, zone])[1]; if (!tz || tz === ZONE) return { date, time };
    try { return T.local(T.moment(date, time, tz)); } catch { return { date, time }; }
  }
  function read(text) {
    const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'), raw = []; let e = null, deep = 0, zone = ZONE;
    for (const l of lines) { if (/^BEGIN:VEVENT/i.test(l)) { e = {}; deep = 0; } else if (/^END:VEVENT/i.test(l)) { if (e) raw.push(e); e = null; } else if (!e) { const z = /^X-WR-TIMEZONE:(\S+)/i.exec(l); if (z) zone = z[1]; } else if (/^BEGIN:/i.test(l)) deep++; else if (/^END:/i.test(l)) deep--; else if (!deep) { const k = l.split(/[:;]/, 1)[0].toUpperCase(); if (!(k in e)) e[k] = l; } }
    const val = (r, k) => r[k] ? clean(r[k].replace(/^[A-Z-]+(?:;(?:[^:"]|"[^"]*")*)?:/i, '')) : '', CANCEL = /^\s*\[?cancell?ed\]?[:\s-]*/i, GAME = /^(.+?)\s+(vs\.?|at|@)\s+(.+)$/i;
    const all = raw.slice(0, 1000).map(r => ({ r, sum: val(r, 'SUMMARY').replace(/\s+/g, ' ').slice(0, 200), a: when(r.DTSTART, zone), b: when(r.DTEND, zone) })).filter(x => x.sum && x.a), names = new Set();
    // "Team - Practice" gives the team's name, which then splits "Team vs Other" safely.
    for (const x of all) { const s = x.sum.replace(CANCEL, ''), i = s.lastIndexOf(' - '); if (i > 0 && !GAME.test(s.slice(i)) && (!GAME.test(s.slice(0, i)) || /practice|training/i.test(s.slice(i)))) names.add(s.slice(0, i)); }
    const teams = [...names].sort((a, b) => b.length - a.length), seen = new Set(), out = [];
    for (const { r, sum, a, b } of all) {
      const s = sum.replace(CANCEL, ''), off = CANCEL.test(sum) || /^CANCELLED$/i.test(val(r, 'STATUS')), t = teams.find(n => s.startsWith(n) && /^ (-|vs\.?|at|@) /i.test(s.slice(n.length))), m = t ? null : GAME.exec(s), rest = t ? s.slice(t.length + 1) : m ? `${m[2]} ${m[3]}` : s, game = /^(vs\.?|at|@)\s+(.+)$/i.exec(rest), name = rest.replace(/^- /, '');
      const desc = val(r, 'DESCRIPTION').replace(CANCEL, ''), where = (/^\s*Location:[ \t]*([^\n]*)/im.exec(desc) || [, ''])[1].replace(/\(Arrival Time.*/i, '').trim(), addr = val(r, 'LOCATION').split('\n').map(x => x.trim()).filter(x => x && !/^united states$/i.test(x)).join(', ').slice(0, 250), arrive = /Arrival Time:\s*(\d{1,2}):(\d\d)\s*([AP])M/i.exec(desc);
      const more = desc.split('\n').filter(l => l.trim() && !/^\s*Location:/i.test(l) && !/^\s*\(?\s*Arrival Time:/i.test(l)).join('\n').trim().slice(0, 500), spot = /^(.*[^\s\-–\u2014,])\s*[-–\u2014,]?\s+((?:court|field|gym)\b\s*\S.*)$/i.exec(where), id = (val(r, 'UID') || `${a.date}-${a.time}-${s}`).slice(0, 120); if (seen.has(id)) continue; seen.add(id);
      // The arrival time is written in the calendar's own time zone, like the start.
      let early = 0; if (arrive && a.time) { const own = /T(\d\d)(\d\d)\d\dZ?\s*$/.exec(r.DTSTART), at = (+arrive[1] % 12 + (/p/i.test(arrive[3]) ? 12 : 0)) * 60 + +arrive[2], n = own && !/Z\s*$/.test(r.DTSTART) ? +own[1] * 60 + +own[2] - at : 0; if (n > 0 && n <= 240) early = n; }
      const end = b && b.time && a.time && b.date === a.date && b.time > a.time ? b.time : null, place = (spot ? spot[1] : where || (addr.length < 60 ? addr : addr.split(',')[0])).slice(0, 200);
      out.push({ id, team: (t || (m ? m[1] : 'Other events')).slice(0, 120), kind: game ? 'game' : /practice|training/i.test(name) && !/\bno\b|cancel|after/i.test(name) ? 'practice' : 'event', away: !!game && !/^vs/i.test(game[1]), name: (game ? game[2] : /^(team )?practice$/i.test(name) ? '' : name).slice(0, 60), date: a.date, start: a.time === '00:00' && !end ? null : a.time, end, early, place: /^tb[ad]$/i.test(place) ? '' : place, field: spot ? spot[2].slice(0, 60) : '', addr, more, off });
    }
    return out;
  }
  const known = n => (State.meta.teams || []).find(t => t.key === key(n) && t.who.every(Q.person));
  // A file from outside. First asks, once for each team, who plays there.
  function take(text) {
    const all = read(text), today = T.today(), live = all.filter(x => x.date >= today || State.events.some(e => e.feed && e.feed.id === x.id && e.date >= today));
    if (!live.length) return sheet('Nothing to add', [h('p', null, all.length ? `That calendar has ${all.length} ${all.length === 1 ? 'item' : 'items'}, and all of them are in the past.` : 'That calendar opened fine, but it is empty.'), h('p', null, 'If you expected practices, get the file for "All games and events", not "Just games".')], [h('button.btn.main', { onclick: closeSheet }, 'OK')]);
    const names = [...new Set(live.map(x => x.team))], ask1 = names.filter(n => !known(n)), got = {}; names.forEach(n => { const k = known(n); if (k) got[n] = k; }); if (!ask1.length) return compare(live, got, all);
    const picks = ask1.map(name => ({ name, who: Q.kids().length === 1 ? [Q.kids()[0].id] : [], tile: /soccer|\bfc\b/i.test(name) ? 'soccer-game' : /basketball|hoops/i.test(name) ? 'basketball-game' : null, skip: false })), err = h('p.err', { role: 'alert' });
    sheet(ask1.length > 1 ? 'Who plays on these teams?' : 'Who plays on this team?', picks.map(p => h('section.whybox', null, h('h3', null, p.name), field('Who', chips('Who, ' + p.name, Q.kids().map(k => [k.id, k.name]), p.who, v => { p.who = v; }, true)), field('Sport', chips('Sport, ' + p.name, SPORTS.map(s => [s[0], s[2]]), p.tile, v => { p.tile = v; })), check('Leave this team out', false, v => p.skip = v))),
      [err, h('button.btn.main', { onclick: () => { if (picks.some(p => !p.skip && (!p.who.length || !p.tile))) return void (err.textContent = 'Choose who plays and the sport, or leave the team out.'); picks.filter(p => !p.skip).forEach(p => { got[p.name] = { key: key(p.name), name: p.name, who: p.who, tile: p.tile }; }); const some = live.filter(x => got[x.team]); if (!some.length) return closeSheet(); compare(some, got, all); } }, 'Next')]);
  }
  const KEEP = ['date', 'start', 'end', 'early', 'place', 'field', 'title', 'notes', 'off'];
  // What one line of the file means for this family.
  function wanted(x, team) {
    const tile = Q.tile(x.kind === 'practice' ? practiceOf(team.tile) : x.kind === 'game' ? team.tile : 'outing'), len = tile.last && tile.last.len || 60, end = x.end || (x.start ? T.clock(Math.min(1439, T.mins(x.start) + (x.kind === 'game' ? len : 60))) : null);
    return { tile, f: { date: x.date, start: x.start && end > x.start ? x.start : null, end: x.start && end > x.start ? end : null, early: x.early, place: x.place, field: x.field, title: x.kind === 'game' ? `${tile.name} ${x.away ? 'at' : 'vs'} ${x.name}`.slice(0, 80) : x.name, notes: [x.addr && 'Address: ' + x.addr, x.more].filter(Boolean).join('\n'), off: x.off } };
  }
  function compare(list, got, all) {
    const today = T.today(), fresh = [], moved = [], ids = new Set(all.map(x => x.id)), kinds = new Set(all.map(x => x.team + x.kind)), used = new Set(); let same = 0, cut = 0; list = [...list].sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
    const near = (a, b) => !a || !b || Math.abs(T.mins(a) - T.mins(b)) <= 60, like = (e, x) => x.kind === 'game' ? key(e.title || '').endsWith(key(x.name)) || !e.title && near(e.start, x.start) : x.kind === 'practice' && !e.title && near(e.start, x.start);
    const say = o => `${T.sayDay(o.date).slice(0, 3)} ${T.sayDate(o.date)}, ${o.start ? T.say(o.start) + (o.end ? ' to ' + T.say(o.end, 1) : '') : 'no time yet'}`;
    for (const x of list) {
      const team = got[x.team]; if (!team) continue; const { tile, f } = wanted(x, team), feed = { id: x.id, team: team.key, kind: x.kind, ...f }; if (x.kind === 'game' && !x.end && x.start) cut++;
      // The same item from an earlier file, or else one that was typed or pasted in for that day.
      const old = State.events.find(e => !e.rule && e.feed && e.feed.id === x.id) || State.events.find(e => !e.rule && !e.feed && !used.has(e.id) && e.tile === tile.id && e.date === x.date && e.who.some(k => team.who.includes(k)) && like(e, x));
      if (!old) { if (!f.off) { const last = tile.last || {}; const { off, ...base } = f; fresh.push({ on: true, o: f, tile, put: { id: newId(), tile: tile.id, who: [...team.who], zone: ZONE, bring: '', drive: last.drive || 0, driver: last.driver || '', status: 'on', school: false, along: x.kind === 'game', screens: false, ...base, feed } }); } continue; }
      used.add(old.id); const was = old.feed; if (was && !x.end && x.start && was.start && was.end) f.end = feed.end = T.clock(Math.min(1439, T.mins(x.start) + T.mins(was.end) - T.mins(was.start)));
      if (!was || was.mine) feed.mine = true; if (was && was.hid) { feed.hid = was.hid; feed.hidOn = was.hidOn; } const put = { ...Rep.copy(old), feed }, diff = [];
      // Only what the team changed is taken over. What was changed here by hand stays.
      for (const k of KEEP) { if (was ? Rep.same(was[k] ?? null, f[k] ?? null) : k === 'title' && old.title || k === 'early' && old.early) continue; if (k === 'off') { if (f.off !== Q.off(old)) { put.status = f.off ? 'cancelled' : 'on'; diff.push(f.off ? 'Cancelled' : 'Back on'); } } else if (k === 'notes') { const mine = (old.notes || '').split('\n').filter(l => !(was ? was.notes : '').split('\n').includes(l) && !/^Address: /.test(l)).join('\n').trim(); put.notes = [f.notes, mine].filter(Boolean).join('\n').slice(0, 2000); if (was) diff.push(k); } else if (!Rep.same(old[k] ?? null, f[k] ?? null) && (was || !(f[k] === null || f[k] === ''))) { put[k] = f[k]; diff.push(k); } }
      if (put.date !== old.date && old.status === 'rained' && !f.off) { put.status = 'on'; diff.push('Back on'); }
      if (put.title !== old.title) delete put.side; if (!put.start || !put.end || put.end <= put.start) { if (put.start && put.start >= (put.end || '')) put.end = T.clock(Math.min(1439, T.mins(put.start) + 60)); }
      if (diff.length || !was) { const text = []; if (was && put.title !== old.title) text.push('Was ' + Q.title(old)); if (was && diff.includes('notes')) text.push('New details: ' + (f.notes.split('\n').filter(l => !was.notes.split('\n').includes(l)).join('. ').slice(0, 160) || 'some were taken out')); if (put.date !== old.date || put.start !== old.start || put.end !== old.end) text.push(`Was ${say(old)}`); if (put.place !== old.place || put.field !== old.field) text.push('Now at ' + ([put.place, put.field].filter(Boolean).join(', ') || 'no place yet')); if (put.early !== old.early) text.push(`Arrive ${put.early} minutes early`); if (diff.includes('Cancelled') || diff.includes('Back on')) text.push(diff.includes('Cancelled') ? 'Cancelled' : 'Back on'); if (text.length) moved.push({ on: true, o: put, tile, put, text: text.join('. ') }); else { same++; if (!was) moved.push({ on: true, quiet: true, put }); } } else { same++; if (!Rep.same(was, feed)) moved.push({ on: true, quiet: true, put }); }
    }
    // Gone from the file. Never taken off by itself, and not mentioned when the file leaves out that kind (a games-only file).
    const gone = State.events.filter(e => e.feed && !e.rule && e.date >= today && !ids.has(e.feed.id) && !Q.off(e) && Object.entries(got).some(([n, t]) => t.key === e.feed.team && kinds.has(n + e.feed.kind))).map(e => ({ on: false, e }));
    // A weekly practice typed in by hand would show twice. It is hidden only on the days the file has too, and every other week stays.
    const twice = State.events.filter(e => e.rule && e.rule.until >= today).map(e => ({ e, at: fresh.filter(x => x.put.feed.kind === 'practice' && x.put.tile === e.tile && x.put.who.some(k => e.who.includes(k)) && Rep.hits(e, x.put.date)) })).filter(t => t.at.length).map(t => ({ ...t, on: t.at.every(x => near(x.put.start, t.e.start) && t.e.who.every(k => x.put.who.includes(k))) })), seen = moved.filter(m => !m.quiet);
    const teamStep = { s: 'meta', put: { k: 'teams', v: [...(State.meta.teams || []).filter(t => !Object.values(got).some(g => g.key === t.key)), ...Object.values(got)] } }, row = (x, t, sub) => h('div.titem.wide', null, check(t, x.on, v => x.on = v), h('span.sub', null, sub)), title = x => `${x.tile.icon} ${x.o.title || x.tile.name}`, n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    if (!fresh.length && !seen.length && !gone.length && !moved.length) return sheet('Nothing has changed', [h('p', null, `All ${same} upcoming items in that file are already on your schedule.`)], [h('button.btn.main', { onclick: closeSheet }, 'OK')]);
    const save = once(() => guard(async () => {
      const add = fresh.filter(x => x.on), up = moved.filter(x => x.on), hide = []; for (const t of twice.filter(t => t.on)) { const e = Rep.copy(t.e); for (const x of t.at.filter(x => x.on)) { e.rule.skip.push(x.put.date); x.put.feed.hid = e.id; x.put.feed.hidOn = x.put.date; for (const k of ['drive', 'driver', 'bring']) if (!x.put[k]) x.put[k] = e[k]; } if (e.rule.skip.length > t.e.rule.skip.length) hide.push({ s: 'events', put: e }); }
      const steps = [...add, ...up].map(x => ({ s: 'events', put: x.put })).concat(hide, gone.filter(x => x.on).map(x => ({ s: 'events', del: x.e.id }))); if (!steps.length) return closeSheet();
      await Clash.watch(async () => { await Store.save('opening a team schedule', [...steps, teamStep]); closeSheet(); const first = [...add, ...up.filter(x => !x.quiet)].map(x => x.put.date).sort()[0]; if (first) window.showWeek(first); else redraw(); undoToast(`Saved. ${n(add.length, 'item', 'items')} added, ${up.filter(x => !x.quiet).length} changed.`); });
    }));
    const box = sheet('Check the team schedule', [h('p.big2', null, [`${fresh.length} new`, `${seen.length} changed`, `${same} the same`].join(', ')), cut ? h('p.sub', null, 'The file gives no end time for some games, so the app uses about an hour.') : null,
      twice.length ? [h('h3', null, 'Typed in by hand before'), h('p.sub', null, 'These would show twice. Ticked ones are hidden on the days the file has. All other weeks stay.'), twice.map(x => row(x, `Hide: ${Q.title(x.e)}, ${n(x.at.length, 'day', 'days')}`, `Every ${WEEKDAYS.filter(([d]) => x.e.rule.days.includes(d)).map(([, s]) => s).join(', ')}, ${sayTime(x.e)}. ${Q.who(x.e)}`))] : null,
      seen.length ? [h('h3', null, 'Changed'), seen.map(x => row(x, title(x), `${say(x.o)}. ${x.text}. ${Q.who(x.put)}`))] : null, gone.length ? [h('h3', null, 'No longer in the file'), h('p.sub', null, 'These stay unless you tick them.'), gone.map(x => row(x, `Take off: ${Q.title(x.e)}`, say(x.e)))] : null,
      fresh.length ? [h('h3', null, 'New'), fresh.map(x => row(x, title(x), [say(x.o), Q.who(x.put), [x.o.place, x.o.field].filter(Boolean).join(', '), x.o.early ? `arrive ${x.o.early} min early` : ''].filter(Boolean).join('. ')))] : null], [h('button.btn.main', { onclick: save }, 'Save')]); settle(box, '.sheetfoot button');
  }

  // ---- Teams: who plays, and taking off what a file brought in ----
  const from = team => State.events.filter(e => e.feed && e.feed.team === team), nameOf = k => (((State.meta.teams || []).find(t => t.key === k)) || {}).name || (k === key('Other events') ? 'Other events' : k);
  // Everything the file added goes. What was typed in by hand first stays, and weekly practices the file hid come back.
  // One team can play for years. Items more than four weeks apart belong to different seasons.
  const seasons = team => { const out = []; for (const e of from(team).sort((a, b) => a.date < b.date ? -1 : 1)) { const g = out.at(-1); if (g && T.add(g.at(-1).date, 28) >= e.date) g.push(e); else out.push([e]); } return out; };
  const span = l => { const say = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), a = l[0].date, b = l.at(-1).date; return a === b ? say(a) : `${a.slice(0, 4) === b.slice(0, 4) ? say(a).replace(/, \d+$/, '') : say(a)} to ${say(b)}`; };
  const drop = (team, only) => guard(async () => {
    const l = only || from(team), all = l.length === from(team).length, back = new Map(), steps = l.map(e => { if (!e.feed.mine) return { s: 'events', del: e.id }; const { feed, ...rest } = Rep.copy(e); return { s: 'events', put: rest }; });
    for (const e of l) { const s = e.feed.hid && (back.get(e.feed.hid) || State.events.find(x => x.id === e.feed.hid && x.rule)); if (s) { const c = back.get(s.id) || Rep.copy(s); c.rule.skip = c.rule.skip.filter(d => d !== e.feed.hidOn); back.set(s.id, c); } }
    await Store.save('removing a team schedule', [...steps, ...[...back.values()].map(put => ({ s: 'events', put })), ...(all ? [{ s: 'meta', put: { k: 'teams', v: (State.meta.teams || []).filter(t => t.key !== team) } }] : [])]);
    closeSheet(); redraw(); undoToast(l.length ? `Removed ${l.length} ${l.length === 1 ? 'item' : 'items'} from the team file.` : 'Team removed.');
  });
  function teams() {
    const keys = [...new Set([...(State.meta.teams || []).map(t => t.key), ...State.events.filter(e => e.feed).map(e => e.feed.team)])];
    sheet('Teams', [keys.length ? h('p', null, 'The app learned these from a team file or a pasted game.') : h('p', null, 'No teams yet. They show up here after you open a team schedule file or paste a game.'), keys.map(k => { const t = (State.meta.teams || []).find(x => x.key === k), n = from(k).length; return h('button.line.grow', { onclick: () => one(k) }, h('span', null, nameOf(k), h('span.sub', null, [t && Q.who(t), t && Q.tile(t.tile).name, n && `${n} from a file`].filter(Boolean).join(', ')))); })], [h('button.btn.main', { onclick: closeSheet }, 'Done')]);
  }
  function one(k) {
    const t = (State.meta.teams || []).find(x => x.key === k), n = from(k).length, f = t && { ...t }, err = h('p.err', { role: 'alert' });
    const save = once(() => guard(async () => {
      if (!f.who.length) return void (err.textContent = 'Choose who plays.'); const was = Q.tile(t.tile), now = Q.tile(f.tile), swap = s => s && s.startsWith(was.name + ' ') ? now.name + s.slice(was.name.length) : s;
      const steps = from(k).filter(e => e.date >= T.today()).map(e => ({ s: 'events', put: { ...Rep.copy(e), ...(Rep.same(e.who, t.who) ? { who: [...f.who] } : {}), ...(e.tile === t.tile ? { tile: f.tile, title: swap(e.title), feed: { ...e.feed, title: swap(e.feed.title) } } : e.tile === practiceOf(t.tile) ? { tile: practiceOf(f.tile) } : {}) } }));
      await Clash.watch(async () => { await Store.save('changing a team', [...steps, { s: 'meta', put: { k: 'teams', v: State.meta.teams.map(x => x.key === k ? f : x) } }]); closeSheet(); redraw(); undoToast('Team saved.'); });
    }));
    const home = f && f.tile === 'basketball-game' && field('Jersey for home games', chips('Jersey for home games', [['white', 'White side'], ['color', 'Color side']], State.meta.homeJersey === 'color' ? 'color' : 'white', v => { guard(async () => { await Store.save('changing the home jersey', [{ s: 'meta', put: { k: 'homeJersey', v } }]); redraw(); }); }));
    const forget = () => ask('Forget this team?', 'The app will ask who plays the next time it sees this team.', [['Forget it', () => drop(k), 'danger'], ['Go back', null, 'quiet']]), list = seasons(k).reverse();
    const gone = l => { const left = l.filter(e => e.date >= T.today()); ask(`Remove ${span(l)}?`, 'This takes off what came from this team\'s file for those dates. Other seasons and anything you typed in yourself stay. You can undo it.', [[`Remove all ${l.length}`, () => drop(k, l), 'danger'], ...(left.length && left.length < l.length ? [[`Only the ${left.length} still to come`, () => drop(k, left)]] : []), ['Go back', null, 'quiet']]); };
    sheet(nameOf(k), [f && field('Who plays', chips('Who plays', Q.kids().map(c => [c.id, c.name]), f.who, v => { f.who = v; }, true)), f && field('Sport', chips('Sport', SPORTS.map(s => [s[0], s[2]]), f.tile, v => { f.tile = v; })), home, n ? [h('h3', null, list.length > 1 ? 'Remove a season' : 'Remove this season'), list.map(l => h('button.btn.danger', { onclick: () => gone(l) }, `${span(l)} (${l.length})`))] : h('button.btn.danger', { onclick: forget }, 'Forget this team')], [err, f ? h('button.btn.main', { onclick: save }, 'Save') : h('button.btn.main', { onclick: closeSheet }, 'Done')]);
  }
  return { is, read, take, practiceOf, seasons, span, drop, teams };
})();
// Web pages worth a look before a game, such as field conditions or a field map. They open in the browser. The app does not read them.
const Links = (() => {
  const all = () => State.meta.links || [], SPORTS = [['', 'Any sport'], ['soccer-game', 'Soccer'], ['basketball-game', 'Basketball'], ['tumbling', 'Tumbling'], ['other-sport', 'Other sport']];
  const ok = u => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
  const fits = (l, o) => { const sport = ['sport', 'game'].includes(Q.tile(o.tile).kind); return sport && (!l.sport || o.tile === l.sport || o.tile === Feed.practiceOf(l.sport)) && (!l.place || `${o.place} ${o.field} ${o.notes}`.toLowerCase().includes(l.place.toLowerCase())); };
  // The club's own pages, from the family's map file. Only ticked ones show, and the address follows that file when it changes.
  const club = () => { const m = Family.sending() && State.meta.maps; return m ? [['club-page', 'Field conditions', m.source, 'The club\'s own open or closed page'], ['club-guide', 'Side guide', m.guide, 'Which side families stand on']].filter(c => ok(c[2])) : []; }, isClub = l => /^club-(page|guide)$/.test(l.id), url = l => (club().find(c => c[0] === l.id) || [])[2] || l.url;
  const choose = (c, on) => put(on ? [...all(), { id: c[0], name: c[1], url: c[2], sport: State.meta.maps.sport, place: '' }] : all().filter(l => l.id !== c[0]), on ? 'adding a link' : 'removing a link');
  const row = o => { const l = all().filter(x => fits(x, o) && ok(x.url)); return l.length ? h('div.row', null, l.map(x => h('a.btn.out', { href: url(x), target: '_blank', rel: 'noopener noreferrer' }, x.name + ' ↗'))) : null; };
  const put = (v, label) => guard(async () => { await Store.save(label, [{ s: 'meta', put: { k: 'links', v } }]); redraw(); list(); });
  function list() {
    const c = club(), own = all().filter(l => !isClub(l) || !c.some(x => x[0] === l.id)); Fields.auto();
    sheet('Fields', [Family.sending() && Fields.panel(), c.length > 0 && h('section.pick', null, h('h2', null, 'Club pages'), h('p', null, 'Tick the ones you want as buttons on every practice and game. The app keeps the addresses up to date.'), c.map(x => h('div', null, check(x[1], all().some(l => l.id === x[0]), v => choose(x, v)), h('p.sub', null, x[3])))),
      h('section.pick', null, h('h2', null, 'Your own links'), own.length ? own.map(l => h('button.line.grow', { onclick: () => edit(l) }, h('span', null, h('b', null, l.name), h('span.sub', null, `${(SPORTS.find(s => s[0] === l.sport) || SPORTS[0])[1]}${l.place ? ', at ' + l.place : ''}`)))) : h('p.sub', null, 'None yet. Any web page can be a button too.'), h('button.btn', { onclick: () => edit(null) }, 'Add a link'))], [h('button.btn.main', { onclick: closeSheet }, 'Done')]);
  }
  function edit(l) {
    const f = l ? { ...l } : { id: newId(), name: '', url: '', sport: '', place: '' }, err = h('p.err', { role: 'alert' });
    sheet(l ? l.name : 'New link', [field('Name on the button', input('text', f.name, v => f.name = v, { maxlength: 40, placeholder: 'Field conditions' })), field('Web address', input('url', f.url, v => f.url = v, { maxlength: 500, placeholder: 'https://', autocapitalize: 'off' })), field('For', chips('For', SPORTS, f.sport, v => { f.sport = v; })), field('Only at this place (optional)', input('text', f.place, v => f.place = v, { maxlength: 80, placeholder: 'One word from the place name' }))],
      [err, h('div.stack', null, h('button.btn.main', { onclick: () => { f.name = f.name.trim(); f.url = f.url.trim(); f.place = f.place.trim(); if (!f.name) return void (err.textContent = 'Give the button a name.'); if (!ok(f.url)) return void (err.textContent = 'The address has to start with https://'); put(l ? all().map(x => x.id === f.id ? f : x) : [...all(), f], 'changing a link'); } }, 'Save'), l && h('button.btn.danger', { onclick: () => put(all().filter(x => x.id !== l.id), 'deleting a link') }, 'Delete'))]);
  }
  return { list, row, all };
})();
