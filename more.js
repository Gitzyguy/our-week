'use strict';
const Backup = (() => {
  const file = () => { const now = T.now(); return [JSON.stringify(Store.backup()), `our-week-${now.date}`]; };
  const done = () => Store.set('lastBackup', Date.now()).then(redraw);
  const download = () => guard(async () => { const [text, name] = file(), a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name + '.json' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); await done(); toast('Backup saved to your downloads.'); });
  // Some phones will not share .json, so the same file goes as .txt there.
  const share = () => guard(async () => { const [text, name] = file(), tries = [new File([text], name + '.json', { type: 'application/json' }), new File([text], name + '.txt', { type: 'text/plain' })], f = navigator.canShare && tries.find(x => navigator.canShare({ files: [x] })); if (!f) return download(); try { await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; throw new Error('Sharing did not work here. Use Save a backup file.'); } await done(); });
  const open = () => { const i = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', onchange: () => i.files[0] && guard(async () => { if (i.files[0].size > 2e7) throw new Error('That file is too big to be a backup.'); take(Files.read(await i.files[0].text())); }) }); i.click(); };
  function take(f) {
    if (f.kind === 'setup') return setup(f);
    const n = f.data.events.length;
    ask('Replace this schedule?', `The file is from ${sayMade(f.made)} and has ${n} ${n === 1 ? 'activity' : 'activities'}. It replaces what is on this device now. One copy of the current schedule is kept, so you can go back.` + (f.bad ? ` ${f.bad} damaged ${f.bad > 1 ? 'entries' : 'entry'} in the file will be left out.` : ''), [['Replace it', async () => { await Store.restore(f); redraw(); toast('Schedule loaded.'); }, 'main'], ['Cancel', null, 'quiet']]);
  }
  function setup(f) {
    const have = new Set(State.events.filter(e => Q.tile(e.tile).kind === 'closed').map(e => e.date)), dates = f.noSchool.filter(d => !have.has(d.date)); let days = dates.length > 0;
    const go = once(() => guard(async () => {
      const steps = f.people.map(p => [Q.person(p.id), p]).filter(([o]) => o).map(([o, p]) => ({ s: 'people', put: { ...o, wake: p.wake || o.wake, out: p.out || o.out, extra: p.extra } }));
      const t = [...f.templates, ...(State.meta.templates || []).filter(x => !f.templates.some(y => y.id === x.id))]; steps.push({ s: 'meta', put: { k: 'templates', v: t } }); if (f.footer) steps.push({ s: 'meta', put: { k: 'footer', v: f.footer } });
      if (days) dates.forEach(d => steps.push({ s: 'events', put: { id: newId(), tile: 'no-school', title: d.title, who: ['family'], date: d.date, zone: ZONE, start: null, end: null, place: '', field: '', notes: '', bring: '', drive: 0, early: 0, driver: '', status: 'on', school: false } }));
      await Store.save('loading the setup file', steps); closeSheet(); redraw(); toast('Setup loaded. Now choose a template.', 'Templates', Templates.choose);
    }));
    sheet('Load this setup file?', [h('p', null, `It has ${f.templates.length} templates and bedtimes. Your activities stay as they are.`), dates.length ? check(`Add ${dates.length} no-school dates`, true, v => days = v) : null], [h('button.btn.main', { onclick: go }, 'Load it')]);
  }
  const goBack = () => guard(async () => { const c = await Store.previous(); if (!c) return toast('There is no earlier schedule kept on this device.'); ask('Go back?', `This brings back the schedule that was here before ${sayMade(new Date(c.made).toISOString())}. You can swap back again.`, [['Go back to it', async () => { await Store.goBack(); redraw(); toast('Earlier schedule is back.'); }, 'main'], ['Cancel', null, 'quiet']]); });
  return { download, share, open, take, goBack };
})();
const Settings = (() => {
  const put = (s, r, label) => guard(async () => { closeSheet(); await Store.save(label, [{ s, put: r }]); redraw(); });
  function person(p) {
    const f = { ...p }; sheet(p.name, [field('Name', input('text', f.name, v => f.name = v, { maxlength: 40 })), field('Letter or short mark on the schedule', input('text', f.mark, v => f.mark = v, { maxlength: 3 })), p.role === 'child' && [h('div.two', null, field('Wake', input('time', f.wake, v => f.wake = v || null)), field('Lights out', input('time', f.out, v => f.out = v || null))), field('Friday, minutes later', input('number', f.extra, v => f.extra = Math.min(240, Math.max(0, Math.round(+v) || 0)), { min: 0, max: 240 }))]], [h('button.btn.main', { onclick: () => put('people', { ...f, name: f.name.trim() || p.name, mark: f.mark.trim() || f.name.trim().slice(0, 1) }, 'changing a person') }, 'Save')]);
  }
  const colors = (v, set, none) => { const row = chips('Color', [...(none ? [[null, 'Same as group']] : []), ...COLORS.map(c => [c, c[0].toUpperCase() + c.slice(1)])], v, set); [...row.children].forEach((b, i) => { const c = COLORS[i - (none ? 1 : 0)]; if (c) b.classList.add('c-' + c); }); return row; };
  function tile(t) {
    const f = { ...t }; sheet(t.name ? 'Change ' + t.name : 'New tile', [field('Name', input('text', f.name, v => f.name = v, { maxlength: 40 })), field('Picture (one emoji)', input('text', f.icon, v => f.icon = v, { maxlength: 12 })), field('Group', select(Q.cats().map(c => [c.id, c.name]), f.cat, v => f.cat = v)), field('Color', colors(f.color, v => { f.color = v; }, true)), check('Show it large on the printed week', f.big, v => f.big = v), check('Counts as active play', f.active, v => f.active = v), check('Hide this tile', f.hidden, v => f.hidden = v)], [h('button.btn.main', { onclick: () => f.name.trim() ? put('tiles', { ...f, name: f.name.trim(), icon: f.icon.trim() || '📌' }, 'changing a tile') : toast('Give it a name.') }, 'Save')]);
  }
  function cat(c) { const f = { ...c }; sheet(c.name ? 'Change ' + c.name : 'New group', [field('Name', input('text', f.name, v => f.name = v, { maxlength: 40 })), field('Color', colors(f.color, v => { f.color = v; })), check('Hide this group', f.hidden, v => f.hidden = v)], [h('button.btn.main', { onclick: () => f.name.trim() ? put('categories', { ...f, name: f.name.trim() }, 'changing a group') : toast('Give it a name.') }, 'Save')]); }
  const move = (s, list, i, n) => guard(async () => { const j = i + n; if (j < 0 || j >= list.length) return; const l = [...list]; [l[i], l[j]] = [l[j], l[i]]; await Store.save('reordering', l.map((r, order) => ({ s, put: { ...r, order } }))); redraw(); });
  const arrows = (s, list, i, name) => [h('button.step', { 'aria-label': `Move ${name} up`, disabled: !i, onclick: () => move(s, list, i, -1) }, '↑'), h('button.step', { 'aria-label': `Move ${name} down`, disabled: i === list.length - 1, onclick: () => move(s, list, i, 1) }, '↓')];
  const tilesView = () => { const cats = Q.cats(); return [
    h('header.bar', null, h('button.round', { 'aria-label': 'Back', onclick: () => go('more') }, '‹'), h('div.mid', null, h('h1', null, 'Tiles and groups'))),
    cats.map((c, i) => { const ts = Q.tilesIn(c.id); return h('section.panel', null, h('div.line.head', null, h('button.grow', { onclick: () => cat(c) }, h('b', null, c.name), c.hidden && ' (hidden)'), arrows('categories', cats, i, c.name)), ts.map((t, j) => h('div.line', null, h('button.grow', { onclick: () => tile(t) }, h('span.dot.c-' + Q.color(t), null, t.icon), t.name, t.hidden && ' (hidden)'), arrows('tiles', ts, j, t.name))), h('button.btn.sm', { onclick: () => tile({ id: newId(), cat: c.id, name: '', icon: '', color: null, order: ts.length, hidden: false, big: false, active: false, kind: 'plain', allDay: false, last: {} }) }, 'Add a tile')); }),
    h('button.btn', { onclick: () => cat({ id: newId(), name: '', color: 'grey', order: cats.length, hidden: false }) }, 'Add a group')]; };
  const footer = () => { let v = State.meta.footer || ''; sheet('Line at the bottom of the printed week', [field('House rules or a reminder', input('text', v, x => v = x, { maxlength: 300 }))], [h('button.btn.main', { onclick: () => guard(async () => { await Store.save('changing the bottom line', [{ s: 'meta', put: { k: 'footer', v } }]); closeSheet(); redraw(); }) }, 'Save')]); };
  const moreView = () => { const last = State.meta.lastBackup, line = (t, fn, sub) => h('button.line.grow', { onclick: fn }, h('span', null, t, sub && h('span.sub', null, sub))); return [
    h('header.bar', null, h('div.mid', null, h('h1', null, 'More'))),
    h('section.panel', null, h('h2', null, 'Schedule'), line('Load a template', Templates.choose, 'School week, weekend, break day'), line('Print', Print.choose), line('Tiles and groups', () => go('tiles'), 'Add, rename, recolor, hide, reorder'), line('Bottom line on the printed week', footer, State.meta.footer || 'Not set')),
    h('section.panel', null, h('h2', null, 'People'), State.people.map(p => line(p.name, () => person(p), p.role === 'child' && p.out ? 'Lights out ' + T.say(p.out) : 'Adult'))),
    h('section.panel', null, h('h2', null, 'Backup and other devices'), h('p.sub', null, last ? 'Last backup: ' + sayMade(new Date(last).toISOString()) : 'No backup yet. This schedule is only on this device.'), line('Send to another device', Backup.share, 'Open the file there with "Open a file"'), line('Save a backup file', Backup.download), line('Open a file', Backup.open, 'A backup or a setup file'), line('Go back to the schedule before the last file', Backup.goBack)),
    h('p.foot', null, `Our Week ${BUILD}. Times are ${ZONE.split('/')[1]} time. Nothing leaves this device unless you send it.`)]; };
  return { moreView, tilesView };
})();
