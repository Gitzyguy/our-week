'use strict';
// Things a parent should know before the day comes: activities that overlap, and dates that are about to run out.
const Clash = (() => {
  const num = t => T.mins(t), main = o => o.start && o.end && !o.auto && !Q.off(o) && Q.tile(o.tile).big && Q.tile(o.tile).kind !== 'closed', kids = o => o.who.includes('family') ? Q.kids().map(k => k.id) : o.who;
  const from = o => num(o.start) - (o.drive || 0) - (o.early || 0), until = o => num(o.end) + (o.drive || 0), tag = o => `${Q.title(o)} (${Q.who(o)}, ${T.say(o.start)})`;
  function pair(x, y) {
    const over = x.start < y.end && y.start < x.end, both = kids(x).filter(k => kids(y).includes(k));
    if (both.length) return over ? both.map(k => `${(Q.person(k) || {}).name} has two things at once: ${Q.title(x)} and ${Q.title(y)}.`) : null;
    const driver = x.driver && x.driver === y.driver && Q.person(x.driver), near = x.place && x.place.toLowerCase() === (y.place || '').toLowerCase();
    // Two practices at once are normal for a family. A game, or one driver for both, is worth a warning.
    if (![x, y].some(o => Q.tile(o.tile).kind === 'game') && !driver || !over && (near || from(x) >= until(y) || from(y) >= until(x))) return null;
    return [`${over ? 'Overlap' : 'Close together, with the drive'}: ${tag(x)} and ${tag(y)}.${driver ? ` ${driver.name} is set to drive to both.` : ''}`];
  }
  function list(a, b) {
    const days = new Map(), out = []; for (const o of Rep.list(State.events, a, b)) if (main(o)) days.has(o.date) ? days.get(o.date).push(o) : days.set(o.date, [o]);
    for (const [date, l] of days) l.forEach((x, i) => l.slice(i + 1).forEach(y => { const text = pair(x, y); if (text) out.push({ date, key: [x.key, y.key].sort().join('|'), text }); })); return out;
  }
  const on = d => list(d, d).flatMap(c => c.text), notes = d => [...new Set([...on(d), ...Plan.notes(d)])];
  const all = () => list(T.today(), T.add(T.today(), 400));
  function show(l) { sheet(l.length > 1 ? 'Some activities overlap' : 'These overlap', [h('p', null, 'It is saved. This is so you know ahead of time.'), h('ul.loaded', null, l.slice(0, 8).map(c => h('li', null, h('b', null, `${T.sayDay(c.date)}, ${T.sayDate(c.date)}`), c.text.map(t => h('span.sub', null, t)))), l.length > 8 && h('li', null, `and ${l.length - 8} more`))], [h('div.stack', null, h('button.btn.main', { onclick: closeSheet }, 'OK'), h('button.btn.quiet', { onclick: () => { closeSheet(); doUndo(); } }, 'Undo the change'))]); }
  // Runs something that saves, then says so if it made a new overlap.
  async function watch(fn) { const was = new Set(all().map(c => c.key)); await fn(); const fresh = all().filter(c => !was.has(c.key)); if (fresh.length) show(fresh); }
  return { list, on, notes, watch };
})();
// One reminder at a time on this week's page, the most pressing first.
const Nudge = (() => {
  const DAY = 864e5, key = e => e.id + '@' + e.rule.until, ended = () => State.meta.ended || [], box = (title, text, acts) => h('section.hello.nudge', null, h('h2', null, title), text && h('p', null, text), h('div.row', null, acts.map(([t, fn, cls]) => h('button.btn.sm' + (cls || ''), { onclick: once(() => guard(fn)) }, t))));
  const days = e => WEEKDAYS.filter(([d]) => e.rule.days.includes(d)).map(([, s]) => s).join(', ');
  // A weekly activity that stops soon or just stopped, unless another one carries on from there.
  const ending = () => { const t = T.today(); return State.events.filter(e => e.rule && Q.tile(e.tile).kind === 'sport' && e.rule.until >= T.add(t, -14) && e.rule.until <= T.add(t, 14) && !ended().includes(key(e)) && Rep.first(e) && !State.events.some(x => x !== e && x.rule && x.tile === e.tile && x.rule.from > e.rule.until && x.who.some(k => e.who.includes(k)))); };
  const close = l => ({ s: 'meta', put: { k: 'ended', v: [...ended(), ...l].slice(-60) } });
  function practices() {
    const l = ending(); if (!l.length) return null; const t = T.today(), next = e => T.add(e.rule.until > t ? e.rule.until : t, 84);
    return box(l.every(e => e.rule.until < t) ? 'Practices have ended' : 'Practices end soon', l.map(e => `${Q.title(e)}, ${days(e)}: last day ${T.sayDate(e.rule.until)}.`).join(' '), [
      ['Keep going 12 more weeks', async () => { const puts = l.map(e => { const c = Rep.copy(e); c.rule.until = next(e); return { s: 'events', put: c }; }); await Clash.watch(async () => { await Store.save('keeping practices going', puts); redraw(); undoToast(`Practices keep going until ${T.sayDate(puts[0].put.rule.until)}.`); }); }, '.main'],
      ['Let them end', async () => { await Store.save('letting practices end', [close(l.map(key))]); redraw(); }]]);
  }
  const school = () => { const s = State.meta.school, t = T.today(); return Q.out(t) && T.diff(s.last, t) >= 30 && !(s.next && s.next > s.last) ? box('When does school start again?', 'Until you set it, every weekday is planned as a day off.', [['Set the date', async () => Settings.school(), '.main']]) : null; };
  function backup() {
    const now = Date.now(), { lastBackup: last, backupAsk: asked } = State.meta; if (now - (last || asked || now) < (last ? 30 : 7) * DAY || now - (asked || 0) < 7 * DAY) return null;
    return box(last ? 'Time for a new backup' : 'No backup yet', `${last ? `The last one is from ${sayMade(new Date(last).toISOString())}. ` : ''}This phone has the only full copy of the schedule.`, [['Save a backup', async () => Backup.share(), '.main'], ['Remind me in a week', async () => { await Store.set('backupAsk', now); redraw(); }]]);
  }
  return { view: () => readOnly() || !State.events.length || shownWeek() !== T.monday(T.today()) ? null : practices() || school() || backup(), close, key, start() { if (!State.meta.backupAsk && !Family.following()) Store.set('backupAsk', Date.now()).catch(() => {}); } };
})();
