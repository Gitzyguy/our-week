'use strict';
// Builds the paper pages. Each one is measured and made smaller until it fits one landscape Letter page.
const Print = (() => {
  const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function page(a, kid) {
    const all = Q.between(a, T.add(a, 6), kid), p = kid && Q.person(kid), kids = p ? [p] : Q.kids(), many = !kid && Q.kids().length > 1;
    const item = o => { const t = Q.tile(o.tile), word = statusWord(o), leave = Q.leave(o); return h('div.pi.c-' + Q.color(t) + (Q.off(o) ? '.off' : ''), null, o.start && h('b', null, sayTime(o, true)), h('div.pn', null, Q.title(o)), h('div.pw', null, t.icon, ' ', (many || o.who.includes('family')) && [badge(o), ' ', Q.who(o)]), word && h('div.pf', null, word), o.place || o.field ? h('div.ps', null, [o.place, o.field].filter(Boolean).join(', ')) : null, leave && !Q.off(o) && h('div.ps', null, 'Leave ' + T.say(leave.time, true)), o.bring && h('div.ps', null, 'Bring: ' + o.bring)); };
    const days = [0, 1, 2, 3, 4, 5, 6].map(n => { const d = T.add(a, n), big = all.filter(o => o.date === d && Q.tile(o.tile).big); return h('div.pd', null, h('h2', null, SHORT[T.wd(d)], h('span', null, ' ' + +d.slice(8))), big.map(item)); });
    // Routine: one line per activity, with the days grouped by time.
    const lines = new Map();
    for (const o of all.filter(x => !Q.tile(x.tile).big && !Q.off(x))) { const k = Q.title(o) + '|' + (many ? o.who : ''), l = lines.get(k) || lines.set(k, { o, times: new Map() }).get(k), t = o.start ? T.say(o.start, true) : 'All day'; l.times.set(t, [...(l.times.get(t) || []), T.wd(o.date)]); }
    const span = ds => { const s = [...new Set(ds)].map(d => (d + 6) % 7).sort(), run = s.length > 2 && s.at(-1) - s[0] === s.length - 1, w = n => SHORT[(n + 1) % 7]; return s.length === 7 ? 'every day' : run ? `${w(s[0])} to ${w(s.at(-1))}` : s.map(w).join(', '); };
    const early = l => l.o.start || '';
    const routine = [...lines.values()].sort((x, y) => early(x).localeCompare(early(y))).map(l => h('div.pr', null, h('b', null, Q.title(l.o)), many && !l.o.who.includes('family') && Q.kids().some(c => !l.o.who.includes(c.id)) ? [' ', badge(l.o)] : null, ' ' + [...l.times].map(([t, ds]) => `${t} (${span(ds)})`).join(', ')));
    const beds = kids.filter(c => c.out).map(c => `${c.name} ${T.say(c.out, true)}`), extra = kids.find(c => c.extra), foot = [beds.length && `Lights out: ${beds.join(', ')}${extra ? ` (Friday ${extra.extra} min later)` : ''}.`, State.meta.footer].filter(Boolean).join(' ');
    return h('div.sheetpage', null, h('div.pin', null, h('div.pt', null, h('h1', null, p ? `${p.name}'s week` : 'Our Week'), h('span', null, `${weekTitle(a)}, ${a.slice(0, 4)}`)), h('div.pg', null, days), routine.length ? h('div.prs', null, h('h3', null, 'The usual routine'), h('div.prl', null, routine)) : null, foot && h('p.pfoot', null, foot)));
  }
  const fits = pg => pg.firstChild.scrollHeight <= pg.clientHeight && ![...pg.querySelectorAll('.pd, .pi')].some(x => x.scrollWidth > x.clientWidth + 1);
  // Sizes are points. Routine text shrinks before the activities do.
  function fit(pg) {
    const box = $('print'); box.classList.add('measure');
    let ok = false; for (let big = 16; big >= 10 && !ok; big -= .5) for (let sm = 12; sm >= 8.5 && !ok; sm -= .5) { pg.style.setProperty('--big', big + 'pt'); pg.style.setProperty('--sm', sm + 'pt'); ok = fits(pg); }
    if (!ok) { const r = pg.querySelector('.prs'); if (r) { r.replaceChildren(h('p', null, 'The usual routine did not fit on this page.')); ok = fits(pg); } }
    if (!ok) { pg.classList.add('tight'); ok = pg.firstChild.scrollHeight <= pg.clientHeight; }
    box.classList.remove('measure'); return ok;
  }
  function build(who, a = shownWeek()) { const pages = who.map(k => page(a, k)); $('print').replaceChildren(...pages); return pages.map(fit).every(Boolean); }
  function run(who) { closeSheet(); if (!build(who)) toast('This week is too full for one page. Some of it is cut off at the bottom.'); setTimeout(() => window.print(), 60); }
  addEventListener('beforeprint', () => { if (!$('print').firstChild) build([null]); });
  addEventListener('afterprint', () => { $('print').replaceChildren(); });
  return { build, run, choose: () => sheet('Print ' + weekTitle(shownWeek()), [h('p', null, 'Choose Letter paper and landscape if your device asks.'), h('div.stack', null, h('button.btn.main', { onclick: () => run([null]) }, 'Whole family, one page'), Q.kids().map(p => h('button.btn', { onclick: () => run([p.id]) }, `${p.name}, one page`)), Q.kids().length > 1 && h('button.btn', { onclick: () => run(Q.kids().map(p => p.id)) }, 'Each child, one page each'))]) };
})();
