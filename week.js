'use strict';
let weekStart = null, kidFilter = null, dayPick = null;
const shownWeek = () => weekStart || T.monday(T.today());
// The one day a phone shows: the one picked, or today, or Monday of another week.
const shownDay = () => { const a = shownWeek(), b = T.add(a, 6), t = T.today(); return dayPick && dayPick >= a && dayPick <= b ? dayPick : t >= a && t <= b ? t : a; };
const toToday = () => { weekStart = dayPick = null; };
const showDay = d => { weekStart = T.monday(d); dayPick = d; };
// With both children shown, an activity is one card that names who comes along, not a second card for that child.
const oneEach = list => list.filter(o => o.need !== 'along'), comes = o => { const l = o.along && !Q.off(o) && !o.who.includes('family') ? Q.kids().filter(k => !o.who.includes(k.id) && (!o.start || Plan.goes(k.id, o, Rep.list(State.events, o.date, o.date)))).map(k => k.name) : []; return l.length ? `${l.join(' and ')} ${l.length > 1 ? 'come' : 'comes'} along` : ''; };
// A screen that only shows the schedule.
const readOnly = () => Family.following() || Kid.full();
const wide = () => matchMedia('(min-width: 900px)').matches;
const routineOn = () => State.meta.routine ?? true;
const weekTitle = a => { const b = T.add(a, 6); return `${T.sayDate(a)} to ${a.slice(5, 7) === b.slice(5, 7) ? +b.slice(8) : T.sayDate(b)}`; };
// Practices, games and appointments are in color. The routine is a thin line, with a letter only when it is not for everyone.
function card(o) {
  // With one child shown, a shared routine item is changed for that child only.
  if (o.auto && kidFilter && o.keys && o.keys.length > 1 && o.keys.includes(kidFilter)) o = { ...o, keys: [kidFilter], who: [kidFilter] };
  const t = Q.tile(o.tile), leave = Q.leave(o), off = Q.off(o), word = statusWord(o), all = o.who.includes('family') || Q.kids().every(k => o.who.includes(k.id));
  const el = h('button.card.c-' + Q.color(t) + (t.big ? '' : '.small') + (off ? '.off' : ''), { onclick: () => readOnly() ? showOnly(o) : o.auto ? Plan.explain(o) : Form.edit(o), 'data-key': o.key, 'data-s': o.start && T.mins(o.start), 'data-e': o.start && T.mins(o.end) },
    h('span.icon', { 'aria-hidden': 'true' }, t.icon), h('span.txt', null, h('span.when', null, !o.start ? 'All day' : t.big ? sayTime(o, true) : T.say(o.start, true)), h('span.name', null, Q.title(o)), o.split && h('span.sub', null, 'One adult each'), word && h('span.flag', null, word), o.pinned && h('span.sub', null, 'Your time'), t.big && comes(o) && h('span.sub', null, comes(o)), t.big && leave && !off && h('span.sub', null, 'Leave ' + T.say(leave.time, true)), t.big && !off && wears(o) && h('span.sub', null, wears(o)), t.big && !off && o.bring && h('span.sub', null, 'Bring: ' + o.bring), t.big && (o.place || o.field) && h('span.sub', null, [o.place, o.field].filter(Boolean).join(', '))), (t.big || !all && !kidFilter) && h('span.marks', null, badge(o)));
  return Drag.watch(el, o);
}
// Free time is left as open space, when everyone shown is free.
const rows = list => list.map(o => o.need !== 'free' ? card(o) : kidFilter || o.who.length === Q.kids().length ? h('div.free', { 'data-s': T.mins(o.start), 'data-e': T.mins(o.end), style: `height:${Math.max(30, Math.min(56, (T.mins(o.end) - T.mins(o.start)) / 2))}px` }, h('span', null, T.say(o.start, true)), h('span', null, 'Free')) : null);
const undoBtn = () => !readOnly() && Store.canUndo() && h('button.btn.sm', { onclick: doUndo }, 'Undo');
const weekMenu = () => { const on = routineOn(), item = (t, fn) => h('button.btn', { onclick: () => { closeSheet(); fn(); } }, t); sheet('This week', [h('div.stack', null, item('Print', Print.choose), !readOnly() && item('Copy last week', copyLast), item(on ? 'Hide the routine' : 'Show the routine', () => guard(async () => { await Store.set('routine', !on); redraw(); })))]); };
function weekView() {
  const a = shownWeek(), b = T.add(a, 6), today = T.today(), big = wide(), pick = shownDay(), show = routineOn(), all = kidFilter ? Q.between(a, b, kidFilter) : oneEach(Q.between(a, b)), go = n => { showDay(T.add(pick, n)); redraw(); }, days = [0, 1, 2, 3, 4, 5, 6].map(n => T.add(a, n)), clash = Clash.list(a, b);
  const col = d => {
    const here = all.filter(o => o.date === d), seen = here.filter(o => show || Q.tile(o.tile).big), hidden = here.length - seen.length;
    return h('section.day' + (d === today ? '.today' : ''), { 'data-date': d }, h('div.dayhead', null, h('h2', null, T.sayDay(d), h('span', null, ' ' + T.sayDate(d)), d === today && h('em', null, 'Today')), big && !readOnly() && h('button.plus', { 'aria-label': 'Add on ' + T.sayDay(d), onclick: () => Form.pickTile(d) }, '+'), !big && undoBtn()), Clash.notes(d).map(n => h('p.warn', null, n)), rows(seen), !seen.length && h('p.none', null, hidden ? 'Only the usual routine' : 'Nothing planned'));
  };
  const cell = d => { const main = all.filter(o => o.date === d && Q.tile(o.tile).big && !Q.off(o)); return h('button' + (d === today ? '.now' : ''), { 'data-day': d, 'aria-pressed': String(d === pick), 'aria-label': `${T.sayDay(d)} ${T.sayDate(d)}${d === today ? ', today' : ''}${main.length ? ', ' + main.map(Q.title).join(', ') : ''}${clash.some(c => c.date === d) ? ', overlap' : ''}`, onclick: () => { showDay(d); redraw(); scrollTo(0, 0); } }, T.sayDay(d).slice(0, 3), clash.some(c => c.date === d) && h('i.bang', { 'aria-hidden': 'true' }, '!'), h('b', null, String(+d.slice(8))), h('span.dots', null, main.slice(0, 4).map(o => h('i.c-' + Q.color(Q.tile(o.tile)))))); };
  const week = h('div.week', null, (big ? days : [pick]).map(col)); const turn = (n, sel) => { showDay(T.add(pick, n)); redraw(); scrollTo(0, 0); const el = document.querySelector(sel); if (el) el.classList.add(n > 0 ? 'inright' : 'inleft'); };
  // On a phone, the day below goes day by day and the numbered days go week by week. A wide screen shows the whole week, so it goes week by week.
  const strip = !big && h('div.strip', { role: 'group', 'aria-label': 'Day' }, days.map(cell)); big ? swipe(week, n => turn(7 * n, '.week')) : (swipe(week, n => turn(n, '.week')), swipe(strip, n => turn(7 * n, '.strip')));
  return [
    Kid.full() && Kid.back(), h('header.bar', null, h('button.round', { 'aria-label': 'Week before', onclick: () => go(-7) }, '‹'), h('div.mid', null, h('h1', null, weekTitle(a)), (big ? a === T.monday(today) : pick === today) ? h('p.here', null, `Today is ${T.sayDay(today)}`) : h('button.back', { onclick: () => { toToday(); redraw(); scrollTo(0, 0); } }, 'Back to today')), h('button.round', { 'aria-label': 'Week after', onclick: () => go(7) }, '›'), h('button.round', { 'aria-label': 'More for this week', onclick: weekMenu }, '⋯')),
    h('div.tools', null, chips('Show', [[null, 'Everyone'], ...Q.kids().map(p => [p.id, p.name])], kidFilter, v => { kidFilter = v; redraw(); }), Kid.full() && h('button.btn.sm.season', { onclick: () => window.openSeason() }, '🏆 Season'), big && undoBtn()),
    Family.install(), Family.trouble(), Nudge.view(), !big && clash.filter(c => c.date !== pick && c.date >= today).slice(0, 2).map(c => h('button.warn.tap', { onclick: () => { showDay(c.date); redraw(); } }, h('b', null, `${T.sayDay(c.date).slice(0, 3)} ${T.sayDate(c.date)}. `), c.text[0])), a === T.monday(today) && (big || pick === today) && Fields.banner(), !readOnly() && !State.meta.auto && State.events.length > 0 && h('div.hello', null, h('h2', null, 'Let the app arrange the routine'), h('p', null, 'Meals, homework, one-on-one time, play, baths and reading can move by themselves whenever a practice is added or changed.'), h('div.row', null, h('button.btn.main', { onclick: Plan.turnOn }, 'Arrange it for me'))),
    !readOnly() && !State.events.length && h('div.hello', null, h('h2', null, 'Start here'), h('p', null, 'Add practices and appointments. The rest of the day arranges itself around them. If you were sent a file, open it instead.'), h('div.row', null, h('button.btn.main', { onclick: () => Form.pickTile(null) }, 'Add a practice'), h('button.btn', { onclick: Backup.open }, 'Open a file'))),
    strip, week,
    !readOnly() && !State.meta.moved && State.events.length > 0 && h('p.foot', null, 'Tap an item to open it. Hold it for options like Delete, or hold and drag it to move it. Swipe the numbered days to change weeks.'),
    State.meta.loaded && h('p.foot', null, 'Schedule from ' + sayMade(State.meta.loaded))];
}
// A sideways swipe goes to the next or previous day. The screen edge is left to the phone's own back swipe.
function swipe(el, go) {
  let s = null; el.addEventListener('touchstart', e => { const t = e.touches[0]; s = e.touches.length === 1 && t.clientX > 24 && t.clientX < innerWidth - 24 ? [t.clientX, t.clientY] : null; }, { passive: true });
  el.addEventListener('touchend', e => { if (!s || Drag.busy()) return; const t = e.changedTouches[0], x = t.clientX - s[0], y = t.clientY - s[1]; s = null; if (Math.abs(x) > 50 && Math.abs(y) < 45) go(x < 0 ? 1 : -1); }, { passive: true });
  el.addEventListener('touchcancel', () => { s = null; });
}
const sayMade = iso => { const l = T.local(Date.parse(iso)); return `${T.sayDate(l.date, true)}, ${T.say(l.time)}`; };
// Repeating activities are in every week already, and games belong to one date, so only the other one-time ones are copied.
const copyLast = once(() => guard(async () => {
  const a = shownWeek(), like = o => [o.tile, o.title, o.who, o.start].join('|'), have = new Set(Q.between(a, T.add(a, 6)).map(o => o.date + like(o)));
  const add = State.events.filter(e => !e.rule && !e.feed && e.date >= T.add(a, -7) && e.date < a && !Q.off(e) && !['game', 'closed', 'movie'].includes(Q.tile(e.tile).kind) && !have.has(T.add(e.date, 7) + like(e))).map(e => ({ s: 'events', put: { ...Rep.copy(e), id: newId(), date: T.add(e.date, 7), status: 'on' } }));
  if (!add.length) return toast('Nothing to copy. Repeating activities are already here, and games are not copied.');
  await Store.save('copying last week', add); redraw(); undoToast(`Copied ${add.length} ${add.length > 1 ? 'activities' : 'activity'}`);
}));
