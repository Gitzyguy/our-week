'use strict';
// Quick add, and the form for one activity.
const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const Form = (() => {
  const PARTS = ['title', 'who', 'start', 'end', 'place', 'field', 'notes', 'bring', 'drive', 'early', 'driver', 'status', 'school', 'along', 'screens', 'jersey', 'side'];
  const places = () => [...new Set(State.events.map(e => e.place).filter(Boolean))].slice(-30);
  function pickTile(day) {
    const cats = Q.cats().filter(c => !c.hidden).map(c => [c, Q.tilesIn(c.id).filter(t => !t.hidden)]).filter(([, t]) => t.length);
    sheet('Add an activity', [h('button.btn', { onclick: () => Game.paste() }, '📋 Paste a shared game or practice'), h('button.btn', { onclick: Backup.open }, '📅 Open a team schedule file'), cats.map(([c, tiles]) => h('section', null, h('h3', null, c.name), h('div.tiles', null, tiles.map(t => h('button.tile.c-' + Q.color(t), { onclick: () => add(t, day) }, h('span.icon', { 'aria-hidden': 'true' }, t.icon), t.name)))))]);
  }
  // Fields shared by adding and editing. f is the working copy and changes as buttons are tapped.
  function body(f, tile, top) {
    let len = f.start && f.end ? T.mins(f.end) - T.mins(f.start) : tile.last.len || 60;
    const endOf = () => { f.end = f.start && T.mins(f.start) + len < 1440 ? T.clock(T.mins(f.start) + len) : null; };
    const start = input('time', f.start, v => { f.start = v || null; endOf(); say(); }), end = input('time', f.end, v => { f.end = v || null; len = f.start && f.end ? T.mins(f.end) - T.mins(f.start) : len; lens.pick(len); say(); });
    const nudge = n => { if (!f.start) return; const m = Math.min(1425, Math.max(0, T.mins(f.start) + n)); f.start = T.clock(m); start.value = f.start; endOf(); say(); };
    // Every half hour from 8:00 AM to 8:30 PM, one part of the day at a time. Opens on the part the start time is in.
    const PARTS = [['am', 'Morning', 480, 690], ['pm', 'Afternoon', 720, 990], ['eve', 'Evening', 1020, 1230]], partOf = t => !t || t >= '17:00' ? 'eve' : t >= '12:00' ? 'pm' : 'am';
    const sets = PARTS.map(([id, name, a, b]) => { const l = []; for (let m = a; m <= b; m += 30) l.push(T.clock(m)); const row = chips('Start time, ' + name, l.map(t => [t, T.say(t, 1), T.say(t)]), f.start, v => { f.start = v; start.value = v; endOf(); say(); }); row.dataset.part = id; return row; });
    const open = id => sets.forEach(r => r.hidden = r.dataset.part !== id), part = chips('Part of the day', PARTS.map(([id, name]) => [id, name]), partOf(f.start), open); part.classList.add('parts');
    const quick = h('div', null, part, sets); quick.pick = t => { sets.forEach(r => r.pick(t)); if (t) { part.pick(partOf(t)); open(partOf(t)); } }; open(partOf(f.start));
    const LENS = [15, 30, 45, 60, 90, 120], lens = chips('Length', [...new Set([...LENS, ...(LENS.includes(len) || len < 1 ? [] : [len])])].sort((a, b) => a - b).map(n => [n, T.len(n)]), len, v => { len = v; endOf(); say(); });
    const line = h('p.sum', { 'aria-live': 'polite' }), say = () => { end.value = f.end || ''; quick.pick(f.start); line.textContent = f.start && f.end ? `${T.say(f.start)} to ${T.say(f.end)}` : ''; };
    const kids = Q.kids().map(p => [p.id, p.name]), who = chips('Who', [...kids, ['family', 'Family']], f.who, v => (f.who = v.includes('family') && !f.who.includes('family') ? ['family'] : v.filter(x => x !== 'family')), true);
    const times = h('div', { hidden: !!f.allDay }, field('Start', h('div', null, quick, h('div.timerow', null, h('button.step', { 'aria-label': '15 minutes earlier', onclick: () => nudge(-15) }, '-15'), start, h('button.step', { 'aria-label': '15 minutes later', onclick: () => nudge(15) }, '+15')))), field('How long', lens), line);
    start.setAttribute('aria-label', 'Start time'); say();
    const spots = h('datalist', { id: 'spots' }, places().map(p => h('option', { value: p })));
    const n = (k, max) => input('number', f[k] || '', v => f[k] = Math.min(max, Math.max(0, Math.round(+v) || 0)), { min: 0, max, inputmode: 'numeric' });
    return [
      tile.id === 'note' && field('What is the note?', input('text', f.title, v => f.title = v, { maxlength: 80, placeholder: 'Picture day, wear white' })),
      field('Who', who), top, times,
      Q.kids().length > 1 && (['sport', 'game'].includes(tile.kind) || f.along) && check('The other child comes along', !!f.along, v => f.along = v),
      /^basketball/.test(tile.id) && jersey(f, tile),
      tile.kind === 'movie' && check('Keep the regular screen time that day too', !!f.screens, v => f.screens = v),
      field('Where (optional)', input('text', f.place, v => f.place = v, { list: 'spots', maxlength: 200, autocomplete: 'off' })), spots,
      h('details', { open: !!(f.notes || f.bring || f.field || f.title && tile.id !== 'note') }, h('summary', null, 'More details'),
        check('All day, no set time', !!f.allDay, v => { f.allDay = v; times.hidden = v; }),
        field('End time', end), tile.id !== 'note' && field('Name to show, if not "' + tile.name + '"', input('text', f.title, v => f.title = v, { maxlength: 80 })),
        field('Field or court', input('text', f.field, v => f.field = v, { maxlength: 60 })), field('What to bring', input('text', f.bring, v => f.bring = v, { maxlength: 300 })),
        h('div.two', null, field('Drive minutes', n('drive', 600)), field('Arrive early, minutes', n('early', 240))),
        field('Who drives', select([['', 'Not set'], ...Q.adults().map(p => [p.id, p.name])], f.driver, v => f.driver = v)),
        field('Notes', h('textarea', { value: f.notes, rows: 3, maxlength: 2000, oninput: e => f.notes = e.target.value })),
        check('Only on school days', !!f.school, v => f.school = v))];
  }
  // Home or away picks the side of the jersey. A tap on White or Color overrules it for this one.
  function jersey(f, tile) {
    const game = tile.id === 'basketball-game', note = h('p.sub', { 'aria-live': 'polite' }), [side, sure] = game ? Maps.sideOf({ ...f, tile: tile.id }) : [null, false];
    const tell = () => { if (!game) return; const w = wears({ ...f, tile: tile.id }); note.textContent = f.jersey ? 'You chose this side.' : w ? `${w}. ${Maps.sideOf({ ...f, tile: tile.id })[0] === 'home' ? 'Home' : 'Away'} game.` : 'Tap Home or Away, and the app picks the side.'; };
    const pick = chips('Jersey', [['', game ? 'Automatic' : 'Not set'], ['white', 'White side'], ['color', 'Color side']], f.jersey || '', v => { f.jersey = v; tell(); }); tell();
    return [game && field('Home or away', chips('Home or away', [['home', 'Home'], ['away', 'Away']], sure ? side : null, v => { f.side = v; tell(); })), h('div', null, field('Jersey', pick), note)];
  }
  const wrong = f => !f.who.length ? 'Choose who this is for.' : f.allDay ? null : !f.start ? 'Choose a start time.' : !f.end || f.end <= f.start ? 'It has to end after it starts, on the same day.' : null;
  const tidy = f => { const o = {}; for (const k of PARTS) o[k] = f[k]; o.along = !!f.along; o.screens = !!f.screens; o.jersey = f.jersey || ''; if (!o.side) delete o.side; o.title = o.title.trim(); o.place = o.place.trim(); if (f.allDay) o.start = o.end = null; return o; };
  const remember = (tile, r) => ({ s: 'tiles', put: { ...Q.tile(tile.id), last: { who: r.who, place: r.place, drive: r.drive, early: r.early, driver: r.driver, ...(r.start ? { start: r.start, len: T.mins(r.end) - T.mins(r.start) } : { ...(tile.last.len ? { len: tile.last.len } : {}) }) } } });
  // more: for a game that was read from a message. notes to show on top, and steps to save with it.
  function add(tile, day, from, more) {
    const l = tile.last || {}, today = T.today(), week = T.monday(day || shownWeek()), kids = Q.kids();
    const f = from ? { ...from } : { title: '', who: l.who || (tile.cat === 'family' || tile.kind === 'closed' ? ['family'] : kids.length === 1 ? [kids[0].id] : []), start: l.start || '17:30', place: l.place || '', field: '', notes: '', bring: '', drive: l.drive || 0, early: l.early || 0, driver: l.driver || '', status: 'on', school: false, along: tile.kind === 'game', screens: false, allDay: tile.allDay };
    if (!from) f.end = T.clock(Math.min(1439, T.mins(f.start) + (l.len || 60)));
    // "at" is the date, or the first day it may start when it repeats. Days are kept as days of the week.
    // The day on the screen is only a guess, so the first tap on another day takes its place.
    let at = day || (T.monday(today) === week ? today : week), guess = !from, days = from && !more ? [] : [T.wd(at)], repeat = tile.kind === 'sport' && !from, untilSet = false;
    const untilFor = d => State.meta.until && State.meta.until > T.add(T.monday(d), 27) ? State.meta.until : T.add(T.monday(d), 83); let until = untilFor(at);
    const dates = () => !T.isDate(at) ? [] : (repeat ? [0, 1, 2, 3, 4, 5, 6].map(n => T.add(at, n)).filter(d => days.includes(T.wd(d))) : days.map(w => T.add(T.monday(at), (w + 6) % 7))).sort();
    const err = h('p.err', { role: 'alert' }), untilBox = field('Until', input('date', until, v => { until = v; untilSet = true; })), row = h('div'), line = h('p.when1', { 'aria-live': 'polite' }), full = d => `${T.sayDay(d)}, ${T.sayDate(d)}`;
    const date = input('date', at, v => { at = v; if (!T.isDate(v)) return tell(); if (!repeat || guess || !days.length) days = [T.wd(v)]; if (!repeat) guess = false; if (!untilSet) { until = untilFor(v); untilBox.querySelector('input').value = until; } draw(); }), dateBox = field('Date', date);
    const tell = () => { const l = dates(); line.textContent = !l.length ? '' : repeat ? `Every ${WEEKDAYS.filter(([d]) => days.includes(d)).map(([, s]) => s).join(', ')}. First one: ${full(l[0])}` : l.length > 1 ? `${l.length} days: ${l.map(d => `${T.sayDay(d).slice(0, 3)} ${T.sayDate(d)}`).join(', ')}` : full(l[0]); };
    const draw = () => {
      untilBox.hidden = !repeat; dateBox.firstChild.textContent = repeat ? 'Start date' : 'Date';
      row.replaceChildren(field(repeat ? 'Repeats on' : 'Days', chips('Days', WEEKDAYS.map(([w, s]) => { const d = T.isDate(at) && !repeat ? T.add(T.monday(at), (w + 6) % 7) : null; return [w, d ? h('span', null, h('b', null, s), ' ' + +d.slice(8)) : s, d ? `${T.sayDay(d)} ${T.sayDate(d)}` : `${T.DAYS[w]}s`]; }), days, v => { if (guess && v.length === 2) v = v.filter(x => x !== days[0]); guess = false; days = v; if (!repeat && v.length) date.value = at = dates()[0]; tell(); return v; }, true))); tell();
    };
    const top = [dateBox, row, check('Every week', repeat, v => { repeat = v; draw(); }), untilBox, line]; draw();
    const save = once(() => guard(async () => {
      const picked = dates(), bad = wrong(f) || (!T.isDate(at) ? 'Choose a date.' : !picked.length ? 'Choose a day.' : repeat && (!T.isDate(until) || until < picked[0]) ? 'The last date has to be after the start date.' : repeat && T.diff(at, until) > 1000 ? 'The last date is too far away.' : null);
      if (bad) return void (err.textContent = bad);
      const r = { ...tidy(f), tile: tile.id, zone: ZONE };
      const made = repeat ? [{ ...r, id: newId(), rule: { days: [...days].sort(), from: picked[0], until, skip: [], changed: {} } }] : picked.map(date => ({ ...r, id: newId(), date }));
      await Clash.watch(async () => {
      await Store.save('adding ' + Q.title(r), [...made.map(put => ({ s: 'events', put })), ...(more ? more.steps : []), remember(tile, r), ...(repeat ? [{ s: 'meta', put: { k: 'until', v: until } }] : [])]);
      if (!picked.includes(shownDay())) showDay(picked[0]);
      closeSheet(); redraw(); undoToast(`Added ${Q.title(r)}, ${repeat ? 'every week from ' : ''}${picked.slice(0, repeat ? 1 : 7).map(d => `${T.sayDay(d).slice(0, 3)} ${T.sayDate(d)}`).join(' and ')}.${State.meta.auto ? ' The routine moved to fit.' : ''}`);
      });
    }));
    sheet(`${tile.icon} ${more && f.title || tile.name}`, [more && more.notes.map(n => h('p.warn', null, n)), more && h('p.big2', null, `${T.sayDay(day)}, ${T.sayDate(day, true)}`), body(f, tile, top)], [err, h('button.btn.main', { onclick: save }, 'Save')]);
  }
  // Asks which ones a change is for. Something that does not repeat needs no question.
  const which = (o, title, go, noOne) => !o.ev.rule ? guard(() => go('all')) : ask(title, 'This one repeats. Which ones?', [...(noOne ? [] : [['Just this one, ' + T.sayDate(o.date), () => go('one')]]), ['This and later', () => go('later')], ['All of them', () => go('all')], ['Go back', null, 'quiet']]);
  async function change(o, patch, scope, rule, label) {
    const recs = Rep.edit(o.ev, o.orig, patch, scope, rule, newId()), dead = recs.find(r => r.rule && !Rep.first(r));
    if (dead) throw new Error('That would leave no days at all, so nothing was changed.');
    await Clash.watch(async () => {
    await Store.save(label, recs.map(put => ({ s: 'events', put }))); redraw();
    const last = recs.at(-1), kept = scope !== 'one' && last.rule ? Object.keys(last.rule.changed).filter(d => Rep.hits(last, d)).length : 0;
    undoToast('Saved' + (kept ? `. ${kept} one-off ${kept > 1 ? 'changes were' : 'change was'} kept.` : ''));
    });
  }
  async function setStatus(o, v) { await change(o, { status: v }, 'one', null, 'changing ' + Q.title(o)); }
  const erase = o => {
    const go = async s => { const r = Rep.remove(o.ev, o.orig, s); await Store.save('deleting ' + Q.title(o), [{ s: 'events', ...r }, ...(s === 'later' && r.put ? [Nudge.close([Nudge.key(r.put)])] : [])]); redraw(); undoToast('Deleted ' + Q.title(o)); }, f = o.ev.feed, all = f ? Feed.seasons(f.team).find(l => l.some(e => e.id === o.ev.id)) || [] : [], n = all.length;
    if (n > 1) return ask('Delete ' + Q.title(o), `It came from a team schedule file, with ${n - 1} ${n === 2 ? 'other' : 'others'}.`, [['Just this one', () => go('all')], [`That whole season, ${Feed.span(all)} (${n})`, () => Feed.drop(f.team, all)], ['Go back', null, 'quiet']]);
    which(o, 'Delete ' + Q.title(o), go);
  };
  const copyOf = o => { const { ev, orig, key, id, date, feed, side, jersey, ...rest } = o; add(Q.tile(o.tile), o.date, { ...rest, title: o.title || '', allDay: o.allDay ?? !o.start, start: o.start || '17:30', end: o.end || '18:30', status: 'on' }); };
  // Held and let go in the same place: the things people do most, without opening the whole form.
  function menu(o, why) {
    const then = fn => () => { closeSheet(); fn(); }, b = (text, fn, cls = '') => h('button.btn' + cls, { onclick: then(fn) }, text), day = T.sayDay(o.date), off = Q.off(o), whose = o.auto && !o.who.includes('family') && Q.kids().length > 1 ? `, ${Q.who(o)}` : '';
    const skip = each => guard(async () => { await Store.save('skipping ' + Q.title(o), [{ s: 'meta', put: { k: 'pins', v: Plan.pinsWith(o, null, each) } }]); redraw(); undoToast(`${Q.title(o)} is off ${each ? 'every ' + day : 'for ' + T.sayDate(o.date)}.`); });
    const list = o.auto ? [b('Open', () => Plan.explain(o)), ...(Plan.canMove(o) ? [b(`Skip it on ${T.sayDate(o.date)}${whose}`, () => skip(false)), b(`Skip it every ${day}${whose}`, () => skip(true))] : [])] :
      [b('✏️ Open and change', () => edit(o)), Maps.mine(o) ? b('🗺 Field map', () => Maps.open(o)) : null, off ? b('Back on', () => guard(() => setStatus(o, 'on'))) : b('🚫 Mark as cancelled', () => guard(() => setStatus(o, 'cancelled'))), !off && ['sport', 'game'].includes(Q.tile(o.tile).kind) ? b('🌧 Mark as rained out', () => guard(() => setStatus(o, 'rained'))) : null, b('Duplicate', () => copyOf(o)), b('Delete', () => erase(o), '.danger')];
    sheet(`${Q.tile(o.tile).icon} ${Q.title(o)}`, [h('p.sub', null, `${day}, ${sayTime(o)}`), why && h('p.sub', null, why), h('div.stack', null, list)]);
  }
  // Dragging: to another day, or to another time on the same day.
  // It changes just that one, and the message offers every week.
  const move = (o, date, start) => guard(async () => {
    const title = Q.title(o), label = 'moving ' + title, other = date !== o.date, day = T.sayDay(date), before = Clash.notes(date); let steps, every, weekly;
    if (!Plan.canMove(o)) return;
    if (o.auto && !other) {
      const r = Plan.tryAt(o, start); if (r.why) return toast(`${title} went back to ${T.say(o.start)}. ${r.why}`);
      steps = [{ s: 'meta', put: { k: 'pins', v: r.pins } }]; every = `Every ${day}`; weekly = () => Store.save(label, [{ s: 'meta', put: { k: 'pins', v: Plan.pinsWith(o, start, true) } }]);
    } else if (o.auto) { // a routine item on another day becomes an activity of its own there
      const who = o.who.includes('family') ? Q.kids().map(k => k.id) : o.who;
      if (Q.between(date, date).some(x => (x.need === o.need || x.tile === o.tile && x.start) && x.who.some(k => k === 'family' || who.includes(k)))) return toast(`${title} went back. ${day} already has it.`);
      steps = [{ s: 'meta', put: { k: 'pins', v: Plan.pinsWith(o, null) } }, { s: 'events', put: { ...tidy({ ...o, title: title === Q.tile(o.tile).name ? '' : title, allDay: false }), id: newId(), tile: o.tile, date, zone: ZONE } }];
    } else {
      if (!other && !o.start) return toast('This is an all-day item. Tap it to give it a time.');
      const patch = other ? { date } : { start, end: T.clock(Math.min(1439, T.mins(start) + T.mins(o.end) - T.mins(o.start))) };
      steps = Rep.edit(o.ev, o.orig, patch, 'one', null, newId()).map(put => ({ s: 'events', put }));
      if (o.ev.rule && T.monday(date) === T.monday(o.orig)) { every = other ? 'Every week' : o.ev.rule.days.length > 1 ? 'Every time' : `Every ${day}`; weekly = () => change(o, patch, 'later', null, label); }
    }
    await Store.save(label, steps); if (!State.meta.moved) await Store.set('moved', true); if (other) showDay(date); redraw();
    const fresh = Clash.notes(date).find(n => !before.includes(n)), again = () => guard(async () => {
      if (Store.canUndo() !== label) return toast('Something else has changed since. Tap the item to change every week.');
      await Store.undo(); await weekly(); redraw(); undoToast(`${title} moved ${every === 'Every week' ? 'every week' : every.toLowerCase().replace(day.toLowerCase(), day)}.`);
    });
    say(`${title} is now ${other ? 'on ' + day : 'at ' + T.say(start)}${every ? ', just this once' : ''}.${fresh ? ' ' + fresh : ''}`, [...(every ? [[every, again]] : []), ['Undo', doUndo]]);
  });
  function edit(o) {
    const tile = Q.tile(o.tile), rule = o.ev.rule, f = { ...o, title: o.title || '', allDay: !o.start, start: o.start || '17:30', end: o.end || '18:30' };
    let days = rule ? [...rule.days] : [], until = rule ? rule.until : T.add(o.date, 83);
    const err = h('p.err', { role: 'alert' }), untilBox = field('Until', input('date', until, v => until = v)); untilBox.hidden = !rule;
    const top = [field('Date', input('date', o.date, v => f.date = v)), field('Status', chips('Status', STATUS, f.status, v => { f.status = v; })), field('Repeats every week on', chips('Repeat days', WEEKDAYS, days, v => { days = v; untilBox.hidden = !v.length; }, true)), untilBox];
    const save = once(() => guard(async () => {
      const newRule = days.length && (!rule || !Rep.same([...days].sort(), [...rule.days].sort()) || until !== rule.until) ? { days: [...days].sort(), until } : null;
      const bad = wrong(f) || (!T.isDate(f.date) ? 'Choose a date.' : rule && !days.length ? 'Choose at least one day, or use Delete to stop it.' : newRule && (!T.isDate(until) || until < (rule ? o.orig : f.date)) ? 'The last date has to be on or after this one.' : newRule && T.diff(f.date, until) > 1000 ? 'The last date is too far away.' : newRule && !rule && !days.includes(T.wd(f.date)) ? `Repeat days should include ${T.sayDay(f.date)}, the date above.` : null);
      if (bad) return void (err.textContent = bad);
      const now = tidy(f), patch = {}; for (const k of PARTS) if (!Rep.same(now[k], o[k] ?? (k === 'title' || k === 'jersey' ? '' : k === 'along' || k === 'screens' ? false : undefined))) patch[k] = now[k];
      if (f.date !== o.date) patch.date = f.date;
      if (!Object.keys(patch).length && !newRule) return closeSheet();
      if (rule && newRule && patch.date) return void (err.textContent = 'Change the date or the repeat days, not both at once.');
      const go = s => change(o, patch, s, newRule, 'changing ' + Q.title(o)), far = rule && patch.date && T.monday(patch.date) !== T.monday(o.orig);
      closeSheet();
      far ? await go('one') : which(o, 'Save the change for', go, !!newRule);
    }));
    const del = () => { closeSheet(); erase(o); }, again = () => copyOf({ ...o, ...f });
    sheet(`${tile.icon} ${Q.title(o)}`, [Maps.button(o), Links.row(o), body(f, tile, top), h('div.row', null, h('button.btn', { onclick: again }, 'Duplicate'), h('button.btn.danger', { onclick: del }, 'Delete'))], [err, h('button.btn.main', { onclick: save }, 'Save')]);
  }
  return { pickTile, add, edit, move, menu };
})();
