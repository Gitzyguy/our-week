'use strict';
let weekStart = null, kidFilter = null;
const shownWeek = () => weekStart || T.monday(T.today());
const wide = () => matchMedia('(min-width: 900px)').matches;
const routineOn = () => State.meta.routine ?? true;
const weekTitle = a => { const b = T.add(a, 6); return `${T.sayDate(a)} to ${a.slice(5, 7) === b.slice(5, 7) ? +b.slice(8) : T.sayDate(b)}`; };
function card(o) {
  const t = Q.tile(o.tile), leave = Q.leave(o), off = Q.off(o), word = statusWord(o);
  const el = h('button.card.c-' + Q.color(t) + (t.big ? '' : '.small') + (off ? '.off' : ''), { onclick: () => o.auto ? Plan.explain(o) : Form.edit(o), draggable: wide() && !o.auto ? 'true' : null, 'data-key': o.key },
    h('span.icon', { 'aria-hidden': 'true' }, t.icon), h('span.txt', null, h('span.when', null, o.start ? sayTime(o, true) : 'All day'), h('span.name', null, Q.title(o)), word && h('span.flag', null, word), o.pinned && h('span.sub', null, 'Your time'), t.big && leave && !off && h('span.sub', null, 'Leave ' + T.say(leave.time, true)), t.big && (o.place || o.field) && h('span.sub', null, [o.place, o.field].filter(Boolean).join(', '))), h('span.marks', null, badge(o)));
  el.ondragstart = e => { e.dataTransfer.setData('text/plain', o.key); e.dataTransfer.effectAllowed = 'move'; dragged = o; }; el.ondragend = () => { dragged = null; document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); };
  return el;
}
let dragged = null;
function weekView() {
  const a = shownWeek(), b = T.add(a, 6), today = T.today(), show = routineOn(), all = Q.between(a, b, kidFilter), go = n => { weekStart = T.add(a, n); redraw(); };
  const col = d => {
    const here = all.filter(o => o.date === d), seen = here.filter(o => show || Q.tile(o.tile).big), hidden = here.length - seen.length;
    const el = h('section.day' + (d === today ? '.today' : ''), { 'data-date': d }, h('div.dayhead', null, h('h2', null, T.sayDay(d), h('span', null, ' ' + T.sayDate(d)), d === today && h('em', null, 'Today')), h('button.plus', { 'aria-label': 'Add on ' + T.sayDay(d), onclick: () => Form.pickTile(d) }, '+')), Plan.notes(d).map(n => h('p.warn', null, n)), seen.map(card), !seen.length && h('p.none', null, hidden ? 'Only the usual routine' : 'Nothing planned'));
    el.ondragover = e => { if (dragged) { e.preventDefault(); el.classList.add('over'); } }; el.ondragleave = e => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); };
    el.ondrop = e => { e.preventDefault(); el.classList.remove('over'); const o = dragged; dragged = null; if (o) Form.move(o, d); };
    return el;
  };
  const undo = Store.canUndo();
  return [
    h('header.bar', null, h('button.round', { 'aria-label': 'Week before', onclick: () => go(-7) }, '‹'), h('div.mid', null, h('h1', null, weekTitle(a)), a !== T.monday(today) && h('button.link', { onclick: () => { weekStart = null; redraw(); } }, 'Go to this week')), h('button.round', { 'aria-label': 'Week after', onclick: () => go(7) }, '›')),
    h('div.tools', null, chips('Show', [[null, 'Everyone'], ...Q.kids().map(p => [p.id, p.name])], kidFilter, v => { kidFilter = v; redraw(); }), h('button.chip', { 'aria-pressed': String(!!show), onclick: () => guard(async () => { await Store.set('routine', !show); redraw(); }) }, 'Routine')),
    h('div.tools', null, h('button.btn.sm', { onclick: Print.choose }, 'Print'), h('button.btn.sm', { onclick: copyLast }, 'Copy last week'), h('button.btn.sm', { disabled: !undo, onclick: doUndo }, 'Undo')),
    !State.meta.auto && State.events.length > 0 && h('div.hello', null, h('h2', null, 'Let the app arrange the routine'), h('p', null, 'Meals, homework, one-on-one time, play, baths and reading can move by themselves whenever a practice is added or changed.'), h('div.row', null, h('button.btn.main', { onclick: Plan.turnOn }, 'Arrange it for me'))),
    !State.events.length && h('div.hello', null, h('h2', null, 'Start here'), h('p', null, 'Add practices and appointments. The rest of the day arranges itself around them. If you were sent a file, open it instead.'), h('div.row', null, h('button.btn.main', { onclick: () => Form.pickTile(null) }, 'Add a practice'), h('button.btn', { onclick: Backup.open }, 'Open a file'))),
    h('div.week', null, [0, 1, 2, 3, 4, 5, 6].map(n => col(T.add(a, n)))),
    State.meta.loaded && h('p.foot', null, 'Schedule from ' + sayMade(State.meta.loaded))];
}
const sayMade = iso => { const l = T.local(Date.parse(iso)); return `${T.sayDate(l.date, true)}, ${T.say(l.time)}`; };
// Repeating activities are in every week already, and games belong to one date, so only the other one-time ones are copied.
const copyLast = once(() => guard(async () => {
  const a = shownWeek(), like = o => [o.tile, o.title, o.who, o.start].join('|'), have = new Set(Q.between(a, T.add(a, 6)).map(o => o.date + like(o)));
  const add = State.events.filter(e => !e.rule && e.date >= T.add(a, -7) && e.date < a && !Q.off(e) && !['game', 'closed'].includes(Q.tile(e.tile).kind) && !have.has(T.add(e.date, 7) + like(e))).map(e => ({ s: 'events', put: { ...Rep.copy(e), id: newId(), date: T.add(e.date, 7), status: 'on' } }));
  if (!add.length) return toast('Nothing to copy. Repeating activities are already here, and games are not copied.');
  await Store.save('copying last week', add); redraw(); undoToast(`Copied ${add.length} ${add.length > 1 ? 'activities' : 'activity'}`);
}));
