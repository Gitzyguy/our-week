'use strict';
// Everything for one sport, in date order, without going week by week.
const Season = (() => {
  let sport = null, kind = 'all', past = false;
  const SHOW = [['all', 'All'], ['game', 'Games'], ['sport', 'Practices']], groupOf = id => Feed.practiceOf(id), kindOf = o => Q.tile(o.tile).kind, icon = id => Q.tile(id).icon, nameOf = id => Q.tile(id).name.replace(/ practice$/i, '');
  const mine = () => State.events.filter(e => ['sport', 'game'].includes(Q.tile(e.tile).kind));
  function items(list) {
    if (!list.length) return []; const moved = e => e.rule ? Object.values(e.rule.changed).map(c => c.date).filter(Boolean) : [], all = list.flatMap(e => e.rule ? [e.rule.from, e.rule.until, ...moved(e)] : [e.date]).sort();
    return Rep.list(list, all[0], all.at(-1)).filter(o => !kidFilter || o.who.includes(kidFilter) || o.who.includes('family'));
  }
  const over = (o, n) => o.date < n.date || o.date === n.date && !!o.end && o.end <= n.time;
  function row(o, next) {
    const word = statusWord(o), game = kindOf(o) === 'game', el = h('button.srow' + (game ? '.game' : '') + (Q.off(o) ? '.off' : ''), { 'data-key': o.key, onclick: () => readOnly() ? showOnly(o) : Form.edit(o) },
      h('span.sdate', null, h('span', null, T.sayDay(o.date).slice(0, 3)), h('b', null, String(+o.date.slice(8)))), h('span.stxt', null, next && h('span.flag.up', null, 'Next'), h('b', null, Q.title(o)), h('span.sub', null, o.start ? sayTime(o) : 'No time yet'), (o.place || o.field) && h('span.sub', null, [o.place, o.field].filter(Boolean).join(', ')), !Q.off(o) && wears(o) && h('span.sub', null, wears(o)), word && h('span.flag', null, word)), h('span.marks', null, badge(o)));
    return Drag.watch(el, o, true);
  }
  function view() {
    const ev = mine(), n = T.now(), back = Kid.full() && h('button.round', { 'aria-label': 'Back to the week', onclick: () => go('week') }, '‹'), ids = [...new Set(ev.map(e => groupOf(e.tile)))].sort((a, b) => Q.tile(a).order - Q.tile(b).order);
    const top = [Kid.full() && Kid.back(), h('header.bar', null, back, h('div.mid', null, h('h1', null, 'Season')))]; if (!ids.length) return [...top, h('p.none', null, 'No sports yet. Add a practice or a game first.')];
    if (!ids.includes(sport)) { const soon = items(ev).find(o => !over(o, n) && !Q.off(o)); sport = soon ? groupOf(soon.tile) : ids[0]; }
    const all = items(ev.filter(e => groupOf(e.tile) === sport)), both = all.some(o => kindOf(o) === 'game') && all.some(o => kindOf(o) === 'sport'), list = both && kind !== 'all' ? all.filter(o => kindOf(o) === kind) : all, done = list.filter(o => over(o, n)), left = list.filter(o => !over(o, n)), next = left.find(o => !Q.off(o)), on = left.filter(o => !Q.off(o)), count = (k, one, many) => { const c = on.filter(o => kindOf(o) === k).length; return c ? `${c} ${c === 1 ? one : many}` : ''; };
    const months = rows => [...new Set(rows.map(o => o.date.slice(0, 7)))].map(m => h('section.smonth', { 'data-month': m }, h('h2', null, new Date(m + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })), rows.filter(o => o.date.startsWith(m)).map(o => row(o, o === next))));
    return [...top, ids.length > 1 && chips('Sport', ids.map(i => [i, `${icon(i)} ${nameOf(i)}`]), sport, v => { sport = v; past = false; redraw(); }), ids.length === 1 && h('h2', null, `${icon(sport)} ${nameOf(sport)}`),
      Q.kids().length > 1 && chips('Who', [[null, 'Everyone'], ...Q.kids().map(p => [p.id, p.name])], kidFilter, v => { kidFilter = v; redraw(); }), both && chips('Show', SHOW, kind, v => { kind = v; redraw(); }),
      h('p.big2', null, on.length ? `${[count('game', 'game', 'games'), count('sport', 'practice', 'practices')].filter(Boolean).join(' and ')} left` : 'Nothing left on the schedule'),
      done.length > 0 && h('button.btn.sm', { onclick: () => { past = !past; redraw(); } }, past ? 'Hide earlier ones' : `Show ${done.length} earlier`), past && h('div.was', null, months(done)), months(left)];
  }
  return { view, items };
})();
