'use strict';
// Reads the message a league app makes when a game is shared:
// A practice or other event starts with "Event:" and has no second team.
//   Game: Team One at Team Two / Date: Friday, January 12, 2040 / Time: 1 - 2 PM CST / Location: Some Center - Court 2 / Address: ...
// The text is not trusted. It is only ever shown as plain text, and nothing is saved before Save is tapped.
const Game = (() => {
  const LABEL = /(^|\s)(game|event|date|time|location|address)\s*:\s*/gi, MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], two = n => String(n).padStart(2, '0');
  const tidy = s => (s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200), key = s => tidy(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function day(s) {
    let m = /\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/i.exec(s.replace(/^[a-z]+day,?\s+/i, '')), d = null;
    if (m && MONTH.includes(m[1].toLowerCase())) d = `${m[3]}-${two(MONTH.indexOf(m[1].toLowerCase()) + 1)}-${two(m[2])}`; else if (m = /\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/.exec(s)) d = `${m[3]}-${two(m[1])}-${two(m[2])}`;
    return T.isDate(d) ? d : null;
  }
  // "1 - 2 PM" means both are PM. "11 - 12 PM" starts in the morning, because 11 PM would be after noon.
  function hours(s) {
    const m = /(\d{1,2})(?::(\d\d))?\s*([ap])?\.?\s*(?:m\b\.?)?\s*(?:-|–|\bto\b)\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s*m\b/i.exec(s), one = /(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s*m\b/i.exec(s), at = (hr, min, ap) => +hr < 1 || +hr > 12 || +(min || 0) > 59 ? null : (+hr % 12 + (ap.toLowerCase() === 'p' ? 12 : 0)) * 60 + +(min || 0);
    if (!m) { const a = one && at(one[1], one[2], one[3]); return a == null ? [null, null] : [T.clock(a), null]; }
    const b = at(m[4], m[5], m[6]); let a = at(m[1], m[2], m[3] || m[6]); if (a === null || b === null) return [null, null]; if (!m[3] && a >= b) a = at(m[1], m[2], m[6].toLowerCase() === 'p' ? 'a' : 'p');
    return a < b ? [T.clock(a), T.clock(b)] : [T.clock(a), null];
  }
  function read(text) {
    text = String(text || '').slice(0, 5000).replace(/\b(?:12(?::00)?\s*)?noon\b/gi, '12:00 PM').replace(/\b(arrival|posted|end)\s+(time|date)\s*:/gi, '$1 $2 '); const marks = [...text.matchAll(LABEL)], f = {}, no = msg => { throw new Error(msg); };
    if (marks.filter(m => /game|event/i.test(m[2])).length > 1) no('That has more than one game or event. Please paste one at a time.');
    marks.forEach((m, i) => { const k = m[2].toLowerCase(); if (!(k in f)) f[k] = tidy(text.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined)); });
    const event = !f.game && !!f.event; if (!f.game && !event || !f.date) no('That does not look like a shared game or practice. It should have lines that start with "Game:" or "Event:", and "Date:".');
    const parts = event ? [f.event] : f.game.split(/\s+(at|@|vs?\.?)\s+/i), notes = []; if (!event && (parts.length < 3 || !parts[0] || !parts[2])) no('The two teams could not be read from: ' + f.game);
    if (parts.length > 3) notes.push('Check the team names. They were hard to tell apart.');
    const date = day(f.date); if (!date) no('The date could not be read from: ' + f.date);
    const named = T.DAYS.find(d => new RegExp('\\b' + d, 'i').test(f.date)); if (named && named !== T.sayDay(date)) notes.push(`The message says ${named}, but ${T.sayDate(date, true)} is a ${T.sayDay(date)}. Check the date.`); if (date < T.today()) notes.push('This date has already passed.');
    const [start, end] = hours(f.time || ''), zone = /\b([EMP])[SD]?T\b/.exec(f.time || ''); if (!start) notes.push('The message has no start time yet. Choose one, or wait for the league.'); if (zone) notes.push(`The message gives the time as ${zone[0]}, not Central. Check the start time.`);
    const spot = /^(.*\S)\s+[-–,]\s+((?:court|field|gym|diamond|rink|pitch)\b.*)$/i.exec(f.location || '');
    if (event) return { event: f.event, date, start, end, place: spot ? spot[1] : f.location || '', field: (spot ? spot[2] : '').slice(0, 60), address: f.address || '', notes };
    return { away: parts[0], home: parts.slice(2).join(' '), sides: /^(at|@)$/i.test(parts[1]), date, start, end, place: spot ? spot[1] : f.location || '', field: (spot ? spot[2] : '').slice(0, 60), address: f.address || '', notes };
  }
  const teams = () => State.meta.teams || [], known = n => teams().find(t => t.key === key(n)), games = () => State.tiles.filter(t => t.kind === 'game' && !t.hidden);
  function paste(first = '') {
    let text = first; const err = h('p.err', { role: 'alert' }), box = h('textarea', { rows: 7, maxlength: 5000, value: text, oninput: e => text = e.target.value, 'aria-label': 'The message' }), go = () => { err.textContent = ''; try { next(read(text)); } catch (e) { err.textContent = e.message; } };
    const clip = () => guard(async () => { try { box.value = text = await navigator.clipboard.readText(); } catch { return toast('Hold your finger in the box and choose Paste.'); } go(); });
    sheet('Add a shared game or practice', [h('p', null, 'In the league app, tap Share and copy the message. Then paste it here.'), navigator.clipboard && navigator.clipboard.readText ? h('button.btn', { onclick: clip }, 'Paste') : null, box], [err, h('button.btn.main', { onclick: go }, 'Read it')]);
    if (first) go();
  }
  // The first time, asks which team is ours. After that it is remembered.
  function next(g) {
    if (g.event) return event(g);
    const a = known(g.away), b = known(g.home); if (!!a !== !!b && Q.tile((a || b).tile).kind === 'game' && (a || b).who.every(Q.person)) return check(g, !!a, a || b);
    let ours = null, who = Q.kids().length === 1 ? [Q.kids()[0].id] : [], tile = games().length === 1 ? games()[0].id : null; const err = h('p.err', { role: 'alert' });
    sheet('Which team is yours?', [field('Your team', chips('Your team', [['away', g.away], ['home', g.home]], null, v => { ours = v; })), field('Who plays', chips('Who plays', Q.kids().map(k => [k.id, k.name]), who, v => { who = v; }, true)), field('Sport', chips('Sport', games().map(t => [t.id, `${t.icon} ${t.name}`]), tile, v => { tile = v; })), h('p.sub', null, 'The app remembers this for the next game.')],
      [err, h('button.btn.main', { onclick: () => { if (!ours || !who.length || !tile) return void (err.textContent = 'Choose your team, who plays, and the sport.'); const name = g[ours]; check(g, ours === 'away', { key: key(name), name, who, tile }); } }, 'Next')]);
  }
  // A practice. The message does not say whose it is, so that is asked unless one saved team is named in it, or there is only one.
  function event(g) {
    const ball = teams().filter(t => Q.tile(t.tile).kind === 'game' && t.who.every(Q.person)), named = ball.filter(t => key(g.event).includes(t.key)), t = named[0] || null, practice = /practice|training|skills/i.test(g.event), sports = State.tiles.filter(x => x.kind === 'sport' && !x.hidden);
    const fill = (who, id) => { const tile = Q.tile(id), last = tile.last || {}, same = State.events.find(e => !e.rule && e.tile === id && e.date === g.date && e.start === g.start && e.who.some(k => who.includes(k))); if (same) return sheet('Already on your schedule', [h('p', null, `${Q.title(same)}: ${T.sayDay(same.date)}, ${T.sayDate(same.date)}${same.start ? ', ' + T.say(same.start) : ''}`)], [h('button.btn.main', { onclick: closeSheet }, 'OK')]);
      const weekly = State.events.some(e => e.rule && e.tile === id && Q.between(g.date, g.date).some(o => o.ev === e) && e.who.some(k => who.includes(k)));
      Form.add(tile, g.date, { title: practice ? '' : g.event.slice(0, 80), who: [...who], start: g.start, end: g.end || (g.start ? T.clock(Math.min(1439, T.mins(g.start) + (last.len || 60))) : null), place: g.place, field: g.field, notes: g.address ? 'Address: ' + g.address : '', bring: '', drive: last.drive || 0, early: last.early || 0, driver: last.driver || '', status: 'on', school: false, along: false, screens: false }, { notes: [...g.notes, ...(weekly ? ['A weekly one is already on this day. Saving adds a second one.'] : [])], steps: [] }); };
    if (t) return fill(t.who, Feed.practiceOf(t.tile)); let who = Q.kids().length === 1 ? [Q.kids()[0].id] : ball.length === 1 ? [...ball[0].who] : [], tile = ball.length === 1 ? Feed.practiceOf(ball[0].tile) : null; const err = h('p.err', { role: 'alert' });
    sheet('Whose is this?', [h('p', null, h('b', null, g.event)), field('Who', chips('Who', Q.kids().map(k => [k.id, k.name]), who, v => { who = v; }, true)), field('Activity', chips('Activity', sports.map(x => [x.id, `${x.icon} ${x.name}`]), tile, v => { tile = v; }))], [err, h('button.btn.main', { onclick: () => { if (!who.length || !tile) return void (err.textContent = 'Choose who it is for, and the activity.'); fill(who, tile); } }, 'Next')]);
  }
  function check(g, away, team) {
    const tile = Q.tile(team.tile), other = away ? g.home : g.away, title = `${tile.name} ${away && g.sides ? 'at' : 'vs'} ${other}`.slice(0, 80), side = g.sides ? (away ? 'Away game.' : 'Home game.') : '', info = [side, g.address && 'Address: ' + g.address].filter(Boolean).join('\n'), last = tile.last || {};
    const end = g.end || (g.start ? T.clock(Math.min(1439, T.mins(g.start) + (last.len || 60))) : null), teamStep = { s: 'meta', put: { k: 'teams', v: [...teams().filter(t => t.key !== team.key), team] } };
    const fresh = () => Form.add(tile, g.date, { title, who: [...team.who], start: g.start, end, place: g.place, field: g.field, notes: info, bring: '', drive: last.drive || 0, early: last.early || 0, driver: last.driver || '', status: 'on', school: false, along: true, screens: false }, { notes: g.notes, steps: [teamStep] });
    // The same opponent still to come, or another game that day, may be this one with a new time.
    const names = [' at ', ' vs '].map(w => key(tile.name + w + other)), had = State.events.filter(e => !e.rule && e.tile === tile.id && e.who.some(k => team.who.includes(k)) && (e.date === g.date || e.date >= T.today() && names.includes(key(e.title)))).sort((x, y) => Math.abs(T.diff(x.date, g.date)) - Math.abs(T.diff(y.date, g.date)))[0];
    if (!had) return fresh();
    const say = (d, s, e, p, c) => `${T.sayDay(d)}, ${T.sayDate(d)}, ${s ? T.say(s) + (e ? ' to ' + T.say(e) : '') : 'no time yet'}${p ? '. ' + [p, c].filter(Boolean).join(', ') : ''}`;
    // Our own notes stay. Only the lines that came from an earlier message are replaced.
    const mine = (had.notes || '').split('\n').filter(l => !/^(Address: |Away game\.$|Home game\.$)/.test(l)).join('\n').trim(), put = { ...had, title, date: g.date, start: g.start || (g.date === had.date ? had.start : null), end: g.start ? end : g.date === had.date ? had.end : null, place: g.place || had.place, field: g.field || (g.place && g.place !== had.place ? '' : had.field), notes: [info, mine].filter(Boolean).join('\n').slice(0, 2000), status: 'on' }; if (title !== had.title) delete put.side;
    if (Rep.same(put, had)) return sheet('Already on your schedule', [h('p', null, `${Q.title(had)}: ${say(had.date, had.start, had.end, had.place, had.field)}`), h('p', null, 'Nothing has changed.')], [h('button.btn.main', { onclick: closeSheet }, 'OK')]);
    const update = once(() => guard(async () => { await Clash.watch(async () => { await Store.save('updating ' + Q.title(put), [{ s: 'events', put }, teamStep]); closeSheet(); window.showWeek(put.date); undoToast('Game updated. Your driver and notes were kept.'); }); }));
    sheet('Is this the same game?', [g.notes.map(n => h('p.warn', null, n)), h('h3', null, 'On your schedule'), h('p', null, `${Q.title(had)}: ${say(had.date, had.start, had.end, had.place, had.field)}`), h('h3', null, 'In the message'), h('p', null, `${title}: ${say(g.date, g.start, end, g.place, g.field)}`)], [h('div.stack', null, h('button.btn.main', { onclick: update }, 'Yes, update it'), h('button.btn', { onclick: fresh }, 'No, add another game'))]);
  }
  // Text handed over by the phone's own Share menu arrives in the address. It is read once and cleared.
  const shared = (() => { const q = new URLSearchParams(location.search), t = ['title', 'text', 'url'].map(k => q.get(k)).filter(Boolean).join('\n'); return t.slice(0, 5000); })();
  return { read, paste, start() { if (shared && !Family.following()) paste(shared); } };
})();
