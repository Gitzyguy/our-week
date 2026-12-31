'use strict';
const Templates = (() => {
  const all = () => State.meta.templates || [];
  const choose = () => sheet('Load a template', [h('p', null, 'You can check and change it before anything is added.'), h('div.stack', null, all().map(t => h('button.btn', { onclick: () => open(t) }, t.name)))]);
  function open(t) {
    const today = T.today(); let from = t.oneDay ? (shownWeek() > today ? shownWeek() : today) : shownWeek(), until = t.oneDay ? from : t.until && t.until > from ? t.until : T.add(from, 83), stop = true;
    const items = t.items.map(i => ({ ...Rep.copy(i), use: true })), old = State.events.filter(e => e.from_template === t.id && e.rule), err = h('p.err', { role: 'alert' });
    const days = i => i.days.length === 7 ? 'Every day' : WEEKDAYS.filter(([n]) => i.days.includes(n)).map(([, s]) => s).join(', ');
    const row = i => h('div.titem', null, check(`${Q.tile(i.tile).icon} ${Q.title(i)}`, true, v => i.use = v), h('span.sub', null, `${days(i)}. ${Q.who(i)}`), i.start && input('time', i.start, v => { const len = T.mins(i.end) - T.mins(i.start); if (T.isTime(v)) { i.start = v; i.end = T.clock(Math.min(1439, T.mins(v) + len)); } }, { 'aria-label': 'Start of ' + Q.title(i) }));
    const save = once(() => guard(async () => {
      const use = items.filter(i => i.use); if (!T.isDate(from) || !T.isDate(until) || until < from || T.diff(from, until) > 1000) return void (err.textContent = 'Check the two dates.');
      const add = use.map(({ use, days, ...i }) => ({ title: '', place: '', field: '', notes: '', bring: '', drive: 0, early: 0, driver: '', status: 'on', school: false, start: null, end: null, ...i, id: newId(), zone: ZONE, from_template: t.id, rule: { days, from, until, skip: [], changed: {} } })).filter(e => Rep.first(e));
      if (!add.length) return void (err.textContent = 'Nothing in it falls on those dates.');
      if (add.some(e => e.start && e.end <= e.start)) return void (err.textContent = 'One of the times runs past midnight.');
      const ends = stop && !t.oneDay ? old.filter(e => e.rule.until >= from).map(e => ({ s: 'events', ...Rep.remove(e, from, 'later') })) : [];
      await Store.save('loading ' + t.name, [...ends, ...add.map(put => ({ s: 'events', put }))]); closeSheet(); redraw(); undoToast(`Added ${add.length} activities`);
    }));
    sheet(t.name, [h('div.two', null, field('From', input('date', from, v => from = v)), field('Until', input('date', until, v => until = v))), old.length && !t.oneDay ? check('Stop the one I loaded before, from that date', true, v => stop = v) : null, items.map(row)], [err, h('button.btn.main', { onclick: save }, 'Add these')]);
  }
  return { choose, open };
})();
