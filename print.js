'use strict';
// Builds the paper pages. Each one is measured and made smaller until it fits one landscape Letter page.
const Print = (() => {
  const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function page(a, kid) {
    const all = kid ? Q.between(a, T.add(a, 6), kid) : oneEach(Q.between(a, T.add(a, 6))), p = kid && Q.person(kid), kids = p ? [p] : Q.kids(), many = !kid && Q.kids().length > 1;
    const item = o => { const t = Q.tile(o.tile), word = statusWord(o), leave = Q.leave(o); return h('div.pi.c-' + Q.color(t) + (Q.off(o) ? '.off' : ''), null, o.start && h('b', null, sayTime(o, true)), h('div.pn', null, Q.title(o)), h('div.pw', null, t.icon, ' ', (many || o.who.includes('family')) && [badge(o), ' ', Q.who(o), many && comes(o) ? '. ' + comes(o) : '']), word && h('div.pf', null, word), o.place || o.field ? h('div.ps', null, [o.place, o.field].filter(Boolean).join(', ')) : null, leave && !Q.off(o) && h('div.ps', null, 'Leave ' + T.say(leave.time, true)), !Q.off(o) && wears(o) && h('div.ps', null, wears(o)), o.bring && h('div.ps', null, 'Bring: ' + o.bring)); };
    const days = [0, 1, 2, 3, 4, 5, 6].map(n => { const d = T.add(a, n), big = all.filter(o => o.date === d && Q.tile(o.tile).big); return h('div.pd', null, h('h2', null, SHORT[T.wd(d)], h('span', null, ' ' + +d.slice(8))), big.map(item)); });
    // The routine goes under each day in time order. Free time is what is left, so it is not printed.
    const everyone = o => !many || o.who.includes('family') || Q.kids().every(c => o.who.includes(c.id));
    const routine = [0, 1, 2, 3, 4, 5, 6].map(n => { const d = T.add(a, n); return h('div.prd', null, all.filter(o => o.date === d && !Q.tile(o.tile).big && !Q.off(o) && o.need !== 'free').map(o => h('div.pr', null, h('b', null, o.start ? T.say(o.start, true) : ''), ' ' + Q.title(o), everyone(o) ? null : [' ', badge(o)]))); });
    days.forEach((el, i) => { if (routine[i].firstChild) el.append(routine[i]); });
    const beds = kids.filter(c => c.out).map(c => `${c.name} ${T.say(c.out, true)}`), extra = kids.find(c => c.extra), foot = [beds.length && `Lights out: ${beds.join(', ')}${extra ? ` (Friday ${extra.extra} min later)` : ''}.`, State.meta.footer].filter(Boolean).join(' ');
    return h('div.sheetpage', null, h('div.pin', null, h('div.pt', null, h('h1', null, p ? `${p.name}'s week` : 'Our Week'), h('span', null, `${weekTitle(a)}, ${a.slice(0, 4)}`)), h('div.pg', null, days), foot && h('p.pfoot', null, foot)));
  }
  const fits = pg => pg.firstChild.scrollHeight <= pg.clientHeight && ![...pg.querySelectorAll('.pd, .pi, .prd')].some(x => x.scrollWidth > x.clientWidth + 1);
  // Sizes are points. Routine text shrinks before the activities do.
  function fit(pg) {
    const box = $('print'); box.classList.add('measure');
    let ok = false; const shrink = least => { for (let big = 16; big >= least && !ok; big -= .5) for (let sm = 12; sm >= 8.5 && !ok; sm -= .5) { pg.style.setProperty('--big', big + 'pt'); pg.style.setProperty('--sm', sm + 'pt'); ok = fits(pg); } };
    shrink(11);
    if (!ok) { pg.querySelectorAll('.prd').forEach(r => r.remove()); pg.querySelector('.pg').after(h('p', null, 'The daily routine did not fit on this page.')); shrink(10); }
    if (!ok) { pg.classList.add('tight'); ok = pg.firstChild.scrollHeight <= pg.clientHeight; }
    box.classList.remove('measure'); return ok;
  }
  function build(who, a = shownWeek()) { const pages = who.map(k => page(a, k)); $('print').replaceChildren(...pages); return pages.map(fit).every(Boolean); }
  let last = [null]; // an iPad draws the page again for the paper, so it must know which page was chosen
  function run(who) { last = who; closeSheet(); if (!build(who)) toast('This week is too full for one page. Some of it is cut off at the bottom.'); setTimeout(() => window.print(), 60); }
  addEventListener('beforeprint', () => { if (!$('print').firstChild) build(last); });
  addEventListener('afterprint', () => { $('print').replaceChildren(); });
  return { build, run, choose: () => sheet('Print ' + weekTitle(shownWeek()), [h('p', null, 'Choose Letter paper and landscape if your device asks.'), h('div.stack', null, h('button.btn.main', { onclick: () => run([null]) }, 'Whole family, one page'), Q.kids().map(p => h('button.btn', { onclick: () => run([p.id]) }, `${p.name}, one page`)), Q.kids().length > 1 && h('button.btn', { onclick: () => run(Q.kids().map(p => p.id)) }, 'Each child, one page each'))]) };
})();
