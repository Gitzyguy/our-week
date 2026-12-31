'use strict';
function todayView() {
  const now = T.now(), d = now.date, all = Q.between(d, d), live = all.filter(o => !Q.off(o)), leaveOf = o => { const l = Q.leave(o); return l && l.date === d ? l.time : l ? '00:00' : o.start; };
  const next = live.find(o => o.start && o.start > now.time && Q.tile(o.tile).big) || live.find(o => o.start && o.start > now.time), leave = next && Q.leave(next), bring = live.filter(o => o.bring && (!o.end || o.end > now.time));
  const soon = !next && Q.between(T.add(d, 1), T.add(d, 7)).find(o => Q.tile(o.tile).big && !Q.off(o));
  return [
    h('header.bar', null, h('div.mid', null, h('h1', null, T.sayDay(d)), h('p', null, T.sayDate(d, true)))),
    h('section.next', null, next ? [h('p', null, 'Next'), h('h2', null, `${Q.tile(next.tile).icon} ${Q.title(next)}`), h('p.big', null, T.say(next.start)), h('p', null, [Q.who(next), next.place, next.field].filter(Boolean).join(', ')), leave && h('p.leave', null, leaveOf(next) <= now.time ? `Time to go. Leave by ${T.say(leave.time)}` : `Leave at ${T.say(leave.time)}`, next.driver && Q.person(next.driver) ? `, ${Q.person(next.driver).name} drives` : '')] : [h('h2', null, 'Nothing more today'), soon && h('p', null, `Coming up: ${Q.title(soon)}, ${T.sayDay(soon.date)}${soon.start ? ' at ' + T.say(soon.start) : ''}`)]),
    bring.length ? h('section.bring', null, h('h2', null, 'Bring'), h('ul', null, bring.map(o => h('li', null, `${Q.title(o)}: ${o.bring}`)))) : null,
    h('section.day', { 'data-date': d }, h('div.dayhead', null, h('h2', null, 'All of today'), h('button.plus', { 'aria-label': 'Add today', onclick: () => Form.pickTile(d) }, '+')), Plan.notes(d).map(n => h('p.warn', null, n)), all.map(card), !all.length && h('p.none', null, 'Nothing planned'))];
}
