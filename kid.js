'use strict';
// One child, one part of one day: big pictures, a check box, and nothing that can change the schedule.
// Small steps the planner does not place, because they need no clock time. They can be changed under More.
const STEPS = [['dress', 'Get dressed', '👕', 'morning', false], ['breakfast', 'Breakfast', '🥣', 'morning', false], ['teeth', 'Brush teeth', '🪥', 'morning', false], ['bag', 'Shoes and backpack', '🎒', 'morning', true], ['teeth-night', 'Brush teeth', '🪥', 'night', false]].map(([id, title, icon, when, school]) => ({ id, title, icon, when, school, on: true }));
const Kid = (() => {
  const PARTS = [['morning', '🌅', 'Morning'], ['afternoon', '☀️', 'Afternoon'], ['evening', '🌙', 'Evening']];
  let picked = null, pickedAt = 0, preview = null;
  const steps = () => State.meta.steps || STEPS, mine = () => Family.kid() || preview;
  // The child's whole day in three parts. Steps without a time keep their place in the list.
  function parts(k, d) {
    const p = Q.person(k), all = Q.between(d, d, k), wd = T.wd(d), s = State.meta.school, closed = all.some(o => Q.tile(o.tile).kind === 'closed' && !Q.off(o)), school = wd > 0 && wd < 6 && !closed && !Q.out(d);
    const live = all.filter(o => o.start && !Q.off(o)), at = id => (live.find(o => o.need === id) || {}).start, evening = at('dinner') || '17:30', noon = school ? s.start : at('lunch') && at('lunch') < evening ? at('lunch') : '12:00' < evening ? '12:00' : evening;
    const out = T.clock(Math.min(1439, T.mins(p.out || '20:30') + (wd === 5 ? p.extra || 0 : 0))), wake = p.wake || '07:00';
    const row = o => { const t = Q.tile(o.tile), l = !Q.off(o) && Q.leave(o); return { id: o.auto ? `${o.need}${['along'].includes(o.need) ? o.start : ''}` : o.key, icon: t.icon, title: Q.title(o), start: o.start, end: o.end, leave: l && l.date === d ? l.time : null, bring: o.bring, wear: o.auto ? '' : wears(o), off: Q.off(o) ? statusWord(o) : '', free: o.need === 'free' || o.need === 'school', school: o.need === 'school', big: t.big }; };
    const list = { morning: [{ id: 'wake', icon: '⏰', title: 'Wake up', start: wake }], afternoon: [], evening: [] }, step = w => steps().filter(x => x.on && x.when === w && (school || !x.school)).map(x => ({ id: 'step-' + x.id, icon: x.icon, title: x.title }));
    list.morning.push(...step('morning')); all.filter(o => o.start).map(row).forEach(r => list[r.start < noon ? 'morning' : r.start < evening ? 'afternoon' : 'evening'].push(r));
    // Bedtime steps come just before reading, or at the end.
    const i = list.evening.findIndex(r => r.id === 'read'); list.evening.splice(i < 0 || list.evening.slice(i + 1).some(r => r.start && !r.free && !r.off) ? list.evening.length : i, 0, ...step('night')); list.evening.push({ id: 'out', icon: '😴', title: 'Lights out', start: out });
    return { list, noon, evening, school, wake, out, notes: all.filter(o => !o.start && !Q.off(o)).map(o => `${Q.tile(o.tile).icon} ${Q.title(o)}`) };
  }
  const partAt = (x, t) => t < x.noon ? 'morning' : t < x.evening ? 'afternoon' : 'evening';
  const ticks = k => { const t = State.meta.ticks; return t && t.d === T.today() ? t.k[k] || [] : []; };
  const tick = (k, id) => guard(async () => { const d = T.today(), t = State.meta.ticks && State.meta.ticks.d === d ? State.meta.ticks : { d, k: {} }, had = t.k[k] || []; await Store.set('ticks', { d, k: { ...t.k, [k]: had.includes(id) ? had.filter(x => x !== id) : [...had, id] } }); redraw(); });
  const left = n => n === 1 ? '1 minute' : n < 60 ? `${n} minutes` : T.len(n).replace(' h', n < 120 ? ' hour' : ' hours').replace(' min', ' minutes');
  function now(x, t, done) {
    const all = [...x.list.morning, ...x.list.afternoon, ...x.list.evening].filter(r => !r.off), m = T.mins(t), timed = all.filter(r => r.start), big = (label, r, bar, text) => h('section.now', null, h('p', null, label), h('h2', null, `${r.icon} ${r.title}`), bar != null && h('div.timebar', { role: 'img', 'aria-label': text }, h('i', { style: `width:${Math.max(0, Math.min(100, bar))}%` })), text && h('p', null, text));
    const next = timed.filter(r => r.start > t && (!r.free || r.school)).sort((a, b) => a.start.localeCompare(b.start))[0], then = next ? `Next: ${next.title} at ${T.say(next.start, true)}.` : '';
    if (t >= x.out) return big('Now', { icon: '🌙', title: 'Good night' });
    const go = timed.find(r => r.leave && r.leave <= t && r.start > t); if (go) return big('Time to go', go, null, `Starts at ${T.say(go.start)}.${go.wear ? ` ${go.wear}.` : ''}${go.bring ? ' Bring: ' + go.bring : ''}`);
    const cur = timed.filter(r => r.end && r.start <= t && r.end > t).sort((a, b) => a.start.localeCompare(b.start)).pop();
    const todo = partAt(x, t) === 'morning' && x.list.morning.find(r => !r.start && !done.includes(r.id));
    if (cur && !(cur.free && todo)) { const e = T.mins(cur.end), b = T.mins(cur.start), soon = timed.find(r => r.leave && r.leave > t && T.mins(r.leave) - m <= 30); return big(done.includes(cur.id) ? 'Done ✓' : 'Now', cur, (m - b) / (e - b) * 100, `${left(e - m)} left. ${soon ? `Leave for ${soon.title} at ${T.say(soon.leave, true)}.` : then}`); }
    if (todo && t >= x.wake) return big('Now', todo, null, next && (next.leave ? `Leave for ${next.title} at ${T.say(next.leave, true)}, in ${left(T.mins(next.leave) - m)}.` : `${next.title} at ${T.say(next.start, true)}, in ${left(T.mins(next.start) - m)}.`));
    return next ? big('Next', next, null, `At ${T.say(next.start)}, in ${left(T.mins(next.start) - m)}.${next.leave ? ` Leave at ${T.say(next.leave, true)}.` : ''}`) : big('Next', { icon: '😴', title: 'Lights out' }, null, 'At ' + T.say(x.out) + '.');
  }
  function view() {
    const k = mine(), p = Q.person(k); if (!p) return [h('div.hello', null, h('h1', null, 'No child chosen'), Family.following() ? Family.panel() : null)];
    const n = T.now(), x = parts(k, n.date), done = ticks(k); if (picked && Date.now() - pickedAt > 120000) picked = null;
    const auto = partAt(x, n.time), show = picked || auto, rows = x.list[show].filter(r => !(r.school && r.end <= n.time)), todo = rows.filter(r => !r.off && !r.free), did = todo.filter(r => done.includes(r.id)).length, news = State.meta.news, fresh = news && news.d === n.date ? news.list : [];
    const row = r => r.free || r.off ? h('div.krow.still', null, h('span.kicon', { 'aria-hidden': 'true' }, r.icon), h('span.kname', null, r.title, r.off && h('span.ksub', null, r.off)), h('span.ktime', null, T.say(r.start, true))) :
      h('button.krow' + (done.includes(r.id) ? '.ticked' : '') + (show === auto && r.end && r.start <= n.time && r.end > n.time ? '.cur' : ''), { 'aria-pressed': String(done.includes(r.id)), 'data-k': r.id, onclick: () => tick(k, r.id) }, h('span.kicon', { 'aria-hidden': 'true' }, r.icon), h('span.kname', null, r.title, r.leave && h('span.ksub', null, 'Leave at ' + T.say(r.leave, true)), r.wear && h('span.ksub', null, r.wear), r.bring && h('span.ksub', null, 'Bring: ' + r.bring)), r.start && h('span.ktime', null, T.say(r.start, true)), h('span.kbox', { 'aria-hidden': 'true' }, '✓'));
    return [
      h('header.khead', null, h('h1', null, `${p.name}, ${T.sayDay(n.date)}`), h('b', null, T.say(n.time, true))),
      h('button.btn', { onclick: () => openFull(true) }, '📅 See the whole week'),
      preview && !Family.kid() && h('div.row', null, h('p.sub', null, 'This is what a child sees.'), h('button.btn.sm', { onclick: () => { preview = null; go('more'); } }, 'Back to my view')),
      fresh.length > 0 && h('section.bring.news', null, h('h2', null, 'What changed'), h('ul', null, fresh.map(t => h('li', null, t))), h('button.btn.sm', { onclick: () => guard(async () => { await Store.set('news', null); redraw(); }) }, 'OK, got it')),
      Family.kid() && Family.kidStale(), x.notes.length > 0 && h('p.warn', null, x.notes.join(', ')),
      h('div.kparts', { role: 'group', 'aria-label': 'Part of the day' }, PARTS.map(([id, icon, label]) => h('button', { 'aria-pressed': String(id === show), onclick: () => { picked = id === auto ? null : id; pickedAt = Date.now(); redraw(); scrollTo(0, 0); } }, h('span', { 'aria-hidden': 'true' }, icon), ' ' + label))),
      show === auto && now(x, n.time, done),
      h('p.kcount', null, todo.length && did === todo.length ? 'All done! 🎉' : `${did} of ${todo.length} done`), h('div.kprog', { role: 'img', 'aria-label': `${did} of ${todo.length} done` }, h('i', { style: `width:${todo.length ? 100 * did / todo.length : 0}%` })),
      h('section.krows', null, rows.map(row)), Family.kid() && parent()];
  }
  // Opens after a hold, so a child does not land in the settings by accident. The keyboard opens it at once.
  function parent() { let t; const open = () => { sheet('For grown-ups', [Family.panel()]); }, b = h('button.link.grown', { onpointerdown: () => { t = setTimeout(open, 1200); }, onpointerup: () => clearTimeout(t), onpointerleave: () => clearTimeout(t), onpointercancel: () => clearTimeout(t), oncontextmenu: e => e.preventDefault(), onclick: e => { if (!e.detail) open(); else if (!$('layer').firstChild) toast('Hold this button to open it.'); } }, 'For grown-ups (hold)'); return b; }

  // ---- The steps, on the phone ----
  const keep = (v, label) => guard(async () => { await Store.save(label, [{ s: 'meta', put: { k: 'steps', v } }]); closeSheet(); redraw(); });
  function edit(s, fresh) {
    const f = { ...s }, all = steps(); sheet(fresh ? 'New step' : s.title, [field('Name', input('text', f.title, v => f.title = v, { maxlength: 40 })), field('Picture (one emoji)', input('text', f.icon, v => f.icon = v, { maxlength: 12 })), field('When', chips('When', [['morning', 'Morning'], ['night', 'Before bed']], f.when, v => { f.when = v; })), check('Only on school days', f.school, v => f.school = v), check('Use it', f.on, v => f.on = v)],
      [h('div.stack', null, h('button.btn.main', { onclick: () => { f.title = f.title.trim(); f.icon = f.icon.trim() || '⭐'; if (!f.title) return toast('Give it a name.'); keep(fresh ? [...all, f] : all.map(x => x.id === f.id ? f : x), 'changing a step'); } }, 'Save'), !fresh && h('button.btn.danger', { onclick: () => keep(all.filter(x => x.id !== f.id), 'deleting a step') }, 'Delete'))]);
  }
  const shift = (i, n) => { const l = [...steps()], j = i + n; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; keep(l, 'reordering'); };
  const stepsView = () => { const l = steps(); return [h('header.bar', null, h('button.round', { 'aria-label': 'Back', onclick: () => go('more') }, '‹'), h('div.mid', null, h('h1', null, 'Morning and bedtime steps'))), h('p.foot', null, 'Small steps shown only on the kids\' screen. They have no clock time.'),
    h('section.panel', null, l.map((s, i) => h('div.line', null, h('button.grow', { onclick: () => edit(s) }, h('span.dot.c-grey', null, s.icon), h('span', null, s.title, h('span.sub', null, !s.on ? 'Off' : (s.when === 'morning' ? 'Morning' : 'Before bed') + (s.school ? ', school days' : '')))), h('button.step', { 'aria-label': `Move ${s.title} up`, disabled: !i, onclick: () => shift(i, -1) }, '↑'), h('button.step', { 'aria-label': `Move ${s.title} down`, disabled: i === l.length - 1, onclick: () => shift(i, 1) }, '↓'))), h('button.btn.sm', { onclick: () => edit({ id: newId(), title: '', icon: '', when: 'morning', school: false, on: true }, true) }, 'Add a step'))]; };
  // The whole week, to look at only. It goes back to the day by itself after a few minutes without a touch.
  let full = false, seen = 0; addEventListener('pointerdown', () => { seen = Date.now(); }, true);
  const openFull = v => { full = v; seen = Date.now(); weekStart = dayPick = kidFilter = null; go(v ? 'week' : 'kid'); }, idle = () => { if (full && Date.now() - seen > 5 * 60000) { closeSheet(); openFull(false); } };
  const back = () => h('button.btn.main', { onclick: () => openFull(false) }, '‹ Back to my day');
  return { full: () => full, openFull, back, idle, view, stepsView, parts, partAt, show(k) { preview = k; picked = null; full = false; go('kid'); }, reset() { preview = picked = null; full = false; } };
})();
// What a device that only shows the schedule opens for an item. It has no way to change it.
function showOnly(o) { const l = !Q.off(o) && Q.leave(o); sheet(`${Q.tile(o.tile).icon} ${Q.title(o)}`, [h('p.big2', null, `${T.sayDay(o.date)}, ${sayTime(o)}`), h('p', null, Q.who(o)), statusWord(o) && h('p.flag', null, statusWord(o)), l && h('p', null, 'Leave at ' + T.say(l.time)), o.driver && Q.person(o.driver) && h('p', null, Q.person(o.driver).name + ' drives'), wears(o) && h('p', null, wears(o)), o.bring && h('p', null, 'Bring: ' + o.bring), h('p.sub', null, 'To change it, use the phone that sends the schedule.')]); }
