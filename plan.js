'use strict';
// Places the daily routine around practices, games and appointments. Nothing it makes is stored: it is worked out again
// whenever something changes, so a new or moved practice never leaves the rest out of order.
// Every spot has a cost. The planner looks for the day with the lowest total. Times inside are minutes after midnight.
const Plan = (() => {
  const STEP = 5, NO = Infinity, SRC = {
    sleep: ['American Academy of Sleep Medicine', 'https://aasm.org/advocacy/position-statements/child-sleep-duration-health-advisory/'], move: ['CDC', 'https://www.cdc.gov/physical-activity-basics/guidelines/children.html'],
    one: ['American Academy of Pediatrics', 'https://downloads.aap.org/AAP/PDF/Family_SpecialTime.pdf'], screen: ['American Academy of Pediatrics', 'https://www.healthychildren.org/English/family-life/Media/Pages/helping-kids-thrive-in-a-digital-world-AAP-policy-explained.aspx'],
    bed: ['University College London study', 'https://www.ucl.ac.uk/news/2013/oct/go-bed-irregular-bedtimes-linked-behavioural-problems-children'], home: ['American Psychological Association', 'https://www.apa.org/monitor/2016/03/homework'], play: ['Study of 70 children', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4060299'] };
  const screenEnd = (c, k) => Math.min(1140, c.out[k] - 60);
  // p: how bad it is to leave out. w: how much it minds being 10 minutes from its best time. best, from, to: per child k.
  const RULES = {
    dinner: { p: 400, w: 1.2, best: () => 1080, from: () => 990, to: () => 1185, why: 'Everyone eats together when that is possible. Early on nights with a late practice.', kind: 'Family preference, not research' },
    lunch: { p: 300, w: 1, best: () => 720, from: () => 660, to: () => 840, why: 'Around noon on days off.', kind: 'Family preference, not research' },
    homework: { p: 320, w: .5, best: c => c.home + 40, to: (c, k) => c.out[k] - 45, why: 'Before practice and before the evening winds down. A common rule of thumb is 10 minutes per grade level, and the proven benefit at this age is small.', kind: 'Rule of thumb', src: 'home' },
    move: { p: 300, w: .8, best: (c, k) => c.offK[k] ? 570 : c.home + 40, to: () => 1140, why: 'Children 6 to 17 need 60 active minutes a day. Practice counts toward it, and this fills in the rest, in daylight when possible.', kind: 'Strong guideline', src: 'move' },
    one: { p: 300, w: .5, best: () => 1110, to: (c, k) => c.out[k], why: '10 to 15 minutes a day with one adult, no screens, and the child picks. Placed when an adult is free, often while the other child is at practice.', kind: 'Expert advice, the exact minutes are not proven', src: 'one' },
    snack: { p: 150, w: 1.5, best: c => c.home + 10, to: c => c.home + 60, why: 'First thing after school.', kind: 'Family preference, not research' },
    read: { p: 150, w: .8, best: (c, k) => c.out[k] - 20, to: (c, k) => c.out[k], why: 'The last thing before lights out, so every night ends the same way. On a late practice night it moves earlier so bedtime can hold.', kind: 'Same bedtime each night: moderate evidence', src: 'bed' },
    bath: { p: 170, w: .7, best: (c, k) => c.out[k] - 45, to: (c, k) => c.out[k], why: 'After the last sport of the day and before reading. Shorter on late nights so lights out does not move.', kind: 'Lights out protects 9 to 12 hours of sleep: strong guideline', src: 'sleep' },
    app: { p: 100, w: .3, best: (c, k) => c.offK[k] ? 780 : c.home + 75, to: screenEnd, why: 'A short learning screen. It ends at least an hour before lights out and is never at a meal.', kind: 'Expert advice', src: 'screen' },
    screen: { p: 60, w: .6, best: () => 870, to: screenEnd, why: 'Fun screens have a set start and end, after active play and at least an hour before lights out.', kind: 'Expert advice for the bedtime gap. The rest is judgment', src: 'screen' },
    speak: { p: 100, w: .6, best: (c, k) => c.offK[k] ? 690 : 1060, to: (c, k) => c.out[k] - 30, why: 'Talking together, with no app.', kind: 'Family preference' },
    chores: { p: 80, w: .5, best: () => 510, to: () => 1080, why: 'Early on a day off, so the rest of the day is open.', kind: 'Family preference, not research' },
    pack: { p: 80, w: .5, best: () => 1140, from: () => 960, to: (c, k) => c.out[k], why: 'The evening before a school day.', kind: 'Family preference, not research' },
    game: { p: 90, w: .6, best: () => 1140, from: () => 990, to: (c, k) => c.out[k], why: 'Friday evening together.', kind: 'Family preference, not research' },
    late: { p: 30, w: .5, best: (c, k) => c.back[k], from: (c, k) => c.back[k], to: (c, k) => c.out[k], why: 'Dinner was early, so there is a light snack after practice.', kind: 'Family preference, not research' },
    free: { why: 'Open time, on purpose. The child chooses. One small study linked more free time to better self-direction.', kind: 'Weak evidence', src: 'play' },
    along: { why: 'This child goes along to the other one\'s activity. One-on-one time can still happen there with the parent who drives. Change it on the activity itself.', kind: 'Your choice' },
    school: { why: 'Set under More, Daily routine.', kind: 'Fixed' } };
  const own = { p: 90, w: .6, best: () => 1020, to: (c, k) => c.out[k], why: 'Your own addition. The app finds it a spot.', kind: 'Family preference' };
  const rule = n => RULES[n.id] || own, num = t => T.mins(t);

  const hit = (a, b, x, y) => a < y && x < b;
  // Another child comes along to this one, unless that child has something of their own at that time.
  const span = o => [num(o.start) - (o.drive || 0) - (o.early || 0), num(o.end) + (o.drive || 0)], goes = (k, o, list) => !list.some(x => x.key !== o.key && x.start && !x.auto && !Q.off(x) && (x.who.includes(k) || x.who.includes('family')) && hit(...span(o), ...span(x)));
  // home: the children with a "No school" entry. One child can be home while the other is at school.
  function setting(date, fixed, home) {
    const wd = T.wd(date), s = State.meta.school, week = wd > 0 && wd < 6, kids = Q.kids(), none = k => week && (Q.out(date) || home.includes(k)), brkK = Object.fromEntries(kids.map(k => [k.id, none(k.id)])), offK = Object.fromEntries(kids.map(k => [k.id, !week || brkK[k.id]])), brk = week && kids.every(k => brkK[k.id]), off = brk || !week, c = { date, wd, brk, off, brkK, offK, kids: kids.map(k => k.id), out: {}, busy: {}, active: {}, sport: {}, back: {}, has: {}, screen: {}, movie: {}, late: {}, away: [], along: [], home: num(s.home), adults: Math.max(1, Q.adults().length), fixed: [] };
    c.open = {}; for (const k of kids) { c.out[k.id] = num(k.out || '20:30') + (wd === 5 ? k.extra || 0 : 0); c.open[k.id] = offK[k.id] ? num(k.wake || '07:00') + 60 : c.home; c.busy[k.id] = []; c.active[k.id] = 0; c.sport[k.id] = 0; c.back[k.id] = 0; c.has[k.id] = new Set(); c.screen[k.id] = 0; c.late[k.id] = 0; }
    for (const o of fixed) {
      if (!o.start || Q.off(o)) continue; const t = Q.tile(o.tile), a = num(o.start), b = num(o.end), gone = a - (o.drive || 0) - (o.early || 0), back = b + (o.drive || 0), who = o.who.includes('family') ? c.kids : o.who.filter(k => c.busy[k]);
      if (who.length) c.fixed.push({ o, who, a: gone, b: back, start: a, end: b });
      for (const k of who) { c.busy[k].push([gone, back]); c.has[k].add(o.tile); if (t.active) { c.active[k] += b - a; c.sport[k] = Math.max(c.sport[k], back); } c.back[k] = Math.max(c.back[k], back); if (SCREENS.includes(o.tile)) c.screen[k] += b - a; if (t.kind === 'movie') c.movie[k] = o.screens ? 1 : 2;
        // An evening out (not a practice): bath and reading wait until everyone is home.
        if (t.big && !t.active && a >= 960 && back > c.out[k] - 90) c.late[k] = Math.max(c.late[k], back); }
      // The other child comes too: not at home for that stretch, but free for one-on-one time once there.
      if (o.along && who.length) for (const k of c.kids) if (!who.includes(k) && goes(k, o, fixed)) { c.busy[k].push([gone, back]); c.back[k] = Math.max(c.back[k], back); c.along.push({ k, o, a, b, gone, back }); }
      if (o.drive || o.driver || ['sport', 'game', 'movie'].includes(t.kind)) c.away.push([gone, back]);
    }
    return c;
  }
  // The list of things to place. A stored activity with the same tile already takes care of that need.
  function wanted(c, notes) {
    const list = [], pins = State.meta.pins || [];
    for (const n of State.meta.needs || []) {
      if (!n.on || n.id === 'pack' && !classTomorrow(c.date)) continue;
      const due = k => c.brkK[k] ? n.brk || ['game', 'speak'].includes(n.id) && n.days.includes(c.wd) : n.days.includes(c.wd), left = c.kids.filter(due).filter(k => n.id === 'move' || n.id === 'screen' || n.tile === 'meals' ? true : !c.has[k].has(n.tile)); if (!left.length || n.id === 'game' && c.kids.every(k => c.movie[k] || c.late[k])) continue;
      for (const who of n.per === 'together' ? [left] : left.map(k => [k])) {
        let min = n.min, short = Math.min(n.short, n.min); if (n.id === 'move') { min -= c.active[who[0]]; if (min < 15) continue; short = Math.min(min, short); }
        if (n.id === 'screen') { min -= c.screen[who[0]]; if (c.movie[who[0]] === 2 || min < Math.min(15, n.min)) continue; short = Math.min(min, short); }
        const key = n.per === 'together' ? 'family' : who[0], pin = pins.find(p => p.n === n.id && p.k === key && p.d === c.date) || pins.find(p => p.n === n.id && p.k === key && p.w === c.wd); if (pin && pin.s === null) continue;
        list.push({ n, r: rule(n), who, key, min, short, solo: n.per === 'solo', pin: pin ? num(pin.s) : null, s: null, len: 0 });
      }
    }
    return list;
  }
  const night = t => t.n.id === 'bath' || t.n.id === 'read';
  function solve(c, list) {
    const free = {}; for (const k of c.kids) { free[k] = new Uint8Array(288).fill(1); for (let i = 0; i < 288; i++) if (i * STEP < c.open[k] || (i + 1) * STEP > c.out[k] || c.busy[k].some(([a, b]) => hit(i * STEP, (i + 1) * STEP, a, b))) free[k][i] = 0; }
    const there = (t, a, b) => t.solo && c.along.some(x => x.k === t.who[0] && a >= x.a && b <= x.b);
    const adults = (a, b) => c.adults - c.away.filter(([x, y]) => hit(a, b, x, y)).length;
    const alone = (t, s, len) => { // cost of a spot, before looking at the other items
      const e = s + len; let v = 0;
      if (t.pin === null && night(t) && t.who.some(k => s < c.late[k])) return NO;
      for (const k of t.who) { for (let i = Math.floor(s / STEP); i < e / STEP; i++) if (!free[k][i] && !(there(t, s, e) && e <= c.out[k])) return NO; if (t.pin === null && (t.r.from && s < t.r.from(c, k) || t.r.to && e > t.r.to(c, k))) return NO;
        const best = t.n.at ? num(t.n.at) : t.r.best(c, k), want = t.n.id === 'read' && !t.n.at ? c.out[k] - len : best; v += t.r.w * Math.abs(s - want) / 10 / t.who.length;
        if (t.n.id === 'bath' && c.sport[k] && s < c.sport[k]) v += 40;
        if (t.n.id === 'homework' && c.sport[k] && s >= c.sport[k]) v += 12;
        if (t.n.id === 'move' && !c.offK[k] && e > 1050) v += (e - 1050) / 4; // getting dark
        for (const f of c.fixed) if (t.n.id === 'dinner' && f.who.includes(k) && f.start > s && f.start - e < 45 && Q.tile(f.o.tile).active) v += 5; }
      if (t.solo) { if (!there(t, s, e) && adults(s, e) < 1) return NO; if (!c.offK[t.who[0]] && s < 1020) v += 3; if (c.fixed.some(f => !f.who.includes(t.who[0]) && s >= f.a && e <= f.b)) v -= 4; }
      if (t.n.id === 'dinner') { const n = adults(s, e); if (n < 1) return NO; v += (c.adults - n) * 6; }
      return v + (t.min - len) * .5;
    };
    const pair = (t, u) => { // cost of two placed items together
      const te = t.s + t.len, ue = u.s + u.len, over = hit(t.s, te, u.s, ue), mine = t.who.some(k => u.who.includes(k));
      if (over && mine) return NO;
      if (!mine) { if (t.solo && u.solo && over && !there(t, t.s, te) && !there(u, u.s, ue)) return adults(Math.max(t.s, u.s), Math.min(te, ue)) < 2 ? NO : 1; return t.n.id === u.n.id && !t.solo && t.s === u.s && t.len === u.len ? t.n.id === 'snack' ? -6 : -1.5 : 0; }
      const order = (a, b, cost) => (t.n.id === a && u.n.id === b && t.s > u.s) || (u.n.id === a && t.n.id === b && u.s > t.s) ? cost : 0;
      return order('move', 'bath', 25) + order('move', 'screen', 15) + order('bath', 'read', 3) + order('snack', 'homework', 6) + order('snack', 'move', 6) + order('dinner', 'late', 200);
    };
    const against = t => { let v = 0; for (const u of list) if (u !== t && u.s !== null) { v += pair(t, u); if (v === NO) return NO; } return v; };
    const base = list.map(t => { const o = []; for (const len of t.short < t.min ? [t.min, Math.max(t.short, Math.ceil((t.min + t.short) / 2 / STEP) * STEP), t.short] : [t.min]) { if (t.pin !== null) { const v = alone(t, t.pin, len); if (v < NO) o.push([v, t.pin, len]); } else for (let s = 360; s + len <= 1440; s += STEP) { const v = alone(t, s, len); if (v < NO) o.push([v, s, len]); } } o.sort((a, b) => a[0] - b[0]); return o; });
    const at = new Map(list.map((t, i) => [t, base[i]]));
    // Best spot for one item with the others held still. Spots are sorted, so it can stop early.
    const put = t => { let best = t.r.p; t.s = null; let bs = null, bl = 0; for (const [v, s, len] of at.get(t)) { if (v - 7 >= best) break; t.s = s; t.len = len; const x = v + against(t); if (x < best) { best = x; bs = s; bl = len; } } t.s = bs; t.len = bl; };
    const own1 = t => t.s === null ? t.r.p : at.get(t).find(([, s, len]) => s === t.s && len === t.len)[0];
    const total = () => { let v = 0; for (let i = 0; i < list.length; i++) { v += own1(list[i]); if (list[i].s !== null) for (let j = 0; j < i; j++) if (list[j].s !== null) v += pair(list[i], list[j]); } return v; };
    list.sort((a, b) => (b.pin !== null) - (a.pin !== null) || b.r.p - a.r.p); list.forEach(put);
    // Then lift out one, two or three neighbours at a time and put them back in another order, as long as that helps.
    let now = total(); const tryWith = set => { const was = set.map(t => [t.s, t.len]); set.forEach(t => t.s = null); set.forEach(put); const v = total(); if (v < now - .001) { now = v; return true; } set.forEach((t, i) => { [t.s, t.len] = was[i]; }); return false; };
    for (let round = 0, more = true; more && round < 6; round++) { more = false; for (const t of list) { if (tryWith([t])) more = true; for (const u of list) if (u !== t && (u.who.some(k => t.who.includes(k)) || t.solo && u.solo) && tryWith([t, u])) more = true; }
      for (const t of list.filter(x => x.s === null || x.len < x.min)) for (const u of list) for (const w of list) if (u !== t && w !== t && u !== w && u.who.some(k => t.who.includes(k)) && w.who.some(k => t.who.includes(k)) && tryWith([t, u, w])) more = true; }
  }
  const memo = new Map();
  const classTomorrow = d => { const n = T.add(d, 1), w = T.wd(n); return w > 0 && w < 6 && !Q.out(n) && Q.home(Rep.list(State.events, n, n), n).length < Q.kids().length; };
  function day(date, fixed, home) {
    const m = State.meta, key = JSON.stringify([date, home, classTomorrow(date), fixed.map(o => [o.key, o.title, o.tile, o.who, o.start, o.end, o.drive, o.early, o.driver, o.status, o.along, o.screens]), m.needs, m.school, m.pins, m.picks, State.people, State.tiles.map(t => [t.id, t.active, t.kind, t.name, t.big])]);
    if (memo.has(key)) return memo.get(key);
    const c = setting(date, fixed, home), notes = [], name = k => (Q.person(k) || {}).name; let list = wanted(c, notes); solve(c, list);
    for (const t of list.filter(x => x.pin !== null && x.s === null)) { notes.push(`${t.n.title} could not stay at ${T.say(T.clock(t.pin))}, so it moved.`); t.pin = null; t.lost = true; }
    if (list.some(t => t.lost)) solve(c, list);
    // A shared meal that cannot be shared is given to each child instead.
    const apart = list.filter(t => t.s === null && t.who.length > 1); if (apart.length) { list = list.flatMap(t => apart.includes(t) ? t.who.map(k => ({ ...t, who: [k] })) : [t]); solve(c, list); }
    const dinner = k => list.find(t => t.n.id === 'dinner' && t.s !== null && t.who.includes(k)), late = c.kids.filter(k => c.sport[k] >= 1140 && dinner(k) && c.sport[k] - dinner(k).s - dinner(k).len >= 90).map(k => ({ n: { id: 'late', tile: 'meals', title: 'Light snack', min: 10 }, r: RULES.late, who: [k], key: k, min: 10, short: 10, solo: false, pin: null, s: null, len: 0 }));
    if (late.length) { list.push(...late); solve(c, list); }
    const items = [], make = (id, tile, title, who, s, e, more) => items.push({ auto: true, need: id, tile, title, who, date, start: T.clock(s), end: T.clock(e), zone: ZONE, place: '', field: '', notes: '', bring: '', drive: 0, early: 0, driver: '', status: 'on', key: `auto@${date}@${id}@${who.join('+')}@${s}`, orig: date, ...more });
    const pupils = c.kids.filter(k => !c.offK[k]); if (pupils.length) make('school', 'school', 'School', pupils, num(m.school.start), num(m.school.end));
    for (const x of c.along) make('along', x.o.tile, `Goes along: ${Q.title(x.o)}`, [x.k], x.gone, x.back);
    const all = c.kids.length > 1 ? ['family'] : c.kids, group = new Map();
    for (const t of list) if (t.n.id === 'screen') { const p = (m.picks || []).find(p => p.d === date && t.who.includes(p.k)); if (p) t.pick = p.t; }
    for (const t of list) if (t.s !== null) { const g = [t.n.id, t.s, t.len, t.pick].join(); group.has(g) ? group.get(g).push(t) : group.set(g, [t]); }
    for (const g of group.values()) { const t = g[0], who = g.flatMap(x => x.who); make(t.n.id, t.pick || t.n.tile, t.pick ? Q.tile(t.pick).name : t.n.title, t.key === 'family' && who.length === c.kids.length ? all : c.kids.filter(k => who.includes(k)), t.s, t.s + t.len, { keys: [...new Set(g.map(x => x.key))], full: t.min, split: t.solo && g.length > 1, pinned: g.some(x => x.pin !== null), moved: c.fixed.filter(f => f.who.some(k => who.includes(k)) || t.solo).map(f => Q.title(f.o)) }); }
    // What is left over is free time.
    const gaps = new Map(); for (const k of c.kids) { const used = [...c.busy[k], ...list.filter(t => t.s !== null && t.who.includes(k)).map(t => [t.s, t.s + t.len])].sort((a, b) => a[0] - b[0]); let from = c.open[k]; for (const [a, b] of [...used, [c.out[k], c.out[k]]]) { if (a - from >= 20) { const g = from + '-' + a; gaps.set(g, [...(gaps.get(g) || []), k]); } from = Math.max(from, b); } }
    for (const [g, who] of gaps) { const [a, b] = g.split('-').map(Number); make('free', 'free-play', 'Free time', who, a, b); }
    const nights = new Map(); for (const k of c.kids) if (c.late[k] > c.out[k]) { const g = c.late[k]; nights.set(g, [...(nights.get(g) || []), k]); }
    for (const [at, who] of nights) { const gone = ['bath', 'read'].filter(id => list.some(t => t.n.id === id && t.s === null && t.who.some(k => who.includes(k)))).map(id => id === 'bath' ? 'bath' : 'reading'); notes.push(`Late night: ${who.map(name).join(' and ')} home at ${T.say(T.clock(Math.min(1439, at)))}, after lights out.${gone.length ? ` No ${gone.join(' or ')} tonight.` : ''}`); }
    for (const t of list) if (t.s === null && t.n.id !== 'late' && !(night(t) && t.who.some(k => c.late[k] > c.out[k]))) notes.push(`No room for ${t.n.title.toLowerCase()}, ${t.who.map(name).join(' and ')}.`);
    for (const k of c.kids) { if (c.back[k] > c.out[k] && c.late[k] !== c.back[k]) notes.push(`${name(k)} is home at ${T.say(T.clock(Math.min(1439, c.back[k])))}, after lights out.`); const f = c.fixed.filter(x => x.who.includes(k)).sort((a, b) => a.start - b.start); f.forEach((x, i) => { const y = f[i + 1]; if (y && y.start < x.end) notes.push(`${name(k)} has two things at once: ${Q.title(x.o)} and ${Q.title(y.o)}.`); else if (y && y.a < x.b) notes.push(`${name(k)}: not enough drive time between ${Q.title(x.o)} and ${Q.title(y.o)}.`); }); }
    const out = { items, notes: [...new Set(notes)] }; if (memo.size > 120) memo.clear(); memo.set(key, out); return out;
  }
  const on = d => { const all = Rep.list(State.events, d, d), home = Q.home(all, d); return [d, all.filter(o => Q.meets(o, home)), home]; };
  const notes = d => State.meta.auto ? day(...on(d)).notes : [];
  // The chosen times with this one changed. start: a time, null to skip it, or 'free' to let the app choose. each: every week on this day.
  const pinsWith = (o, start, each) => { const wd = T.wd(o.date), other = p => !(p.n === o.need && o.keys.includes(p.k) && (each ? p.w === wd || p.d && T.wd(p.d) === wd : p.d === o.date)), pins = (State.meta.pins || []).filter(other); if (start !== 'free') o.keys.forEach(k => pins.push({ n: o.need, k, ...(each ? { w: wd } : { d: o.date }), s: start })); return pins; };
  const canMove = o => !o.auto || !!o.keys && o.need !== 'late';
  // Works out the day with a routine item at a new time, without saving. Says why if it cannot be there.
  function tryAt(o, start) {
    const was = State.meta.pins, pins = pinsWith(o, start); let d; State.meta.pins = pins; try { d = day(...on(o.date)); } finally { State.meta.pins = was; }
    if (o.keys.every(k => d.items.some(x => x.need === o.need && x.pinned && x.start === start && x.keys.includes(k)))) return { pins };
    const c = setting(...on(o.date)), s = num(start), e = s + 5, kids = o.who.includes('family') ? c.kids : o.who, end = s + Math.min(num(o.end) - num(o.start), (State.meta.needs.find(n => n.id === o.need) || {}).short || 999);
    if (kids.some(k => end > c.out[k])) return { why: 'That runs past lights out.' };
    if (kids.some(k => !c.offK[k] && s < c.open[k])) return { why: 'School is not over by then.' };
    if (kids.some(k => s < c.open[k])) return { why: 'That is too early in the morning.' };
    const f = c.fixed.find(f => hit(s, Math.max(e, end), f.a, f.b) && (f.who.some(k => kids.includes(k)) || f.o.along)); if (f) return { why: `${Q.title(f.o)}${hit(s, end, f.start, f.end) ? ' is' : ' travel is'} at that time.` };
    return { why: ['one', 'dinner'].includes(o.need) ? 'No adult is free at that time.' : 'It does not fit there.' };
  }

  // Why it is there, and how to overrule it.
  function explain(o) {
    const need = (State.meta.needs || []).find(n => n.id === o.need), r = RULES[o.need] || own, src = SRC[r.src], dayName = T.sayDay(o.date), fixed = !canMove(o);
    const len = num(o.end) - num(o.start), why = [r.why]; if (o.full > len) why.push(`Shortened from ${o.full} to ${len} minutes to fit today.`); if (o.moved && o.moved.length && !o.pinned) why.push(`Placed around: ${[...new Set(o.moved)].join(', ')}.`); if (o.pinned) why.push('You chose this time.');
    let start = o.start, each = false; const save = (s, label) => once(() => guard(async () => { if (s === undefined && !T.isTime(start)) return; if (s === undefined && !each) { const t = tryAt(o, start); if (t.why) return toast(`${o.title} cannot be at ${T.say(start)}. ${t.why}`); } const pins = pinsWith(o, s === undefined ? start : s, each); await Store.save(label, [{ s: 'meta', put: { k: 'pins', v: pins } }]); closeSheet(); redraw(); undoToast('Done. The rest moved to fit.'); }));
    // Which kind of screen time it is. All kinds share the same minutes.
    const kinds = o.need === 'screen' && chips('What kind', SCREENS.filter(s => !Q.tile(s).hidden).map(s => [s, s === 'screen' ? 'Any' : Q.tile(s).name]), SCREENS.includes(o.tile) ? o.tile : 'screen', v => { guard(async () => { const rest = (State.meta.picks || []).filter(p => !(p.d === o.date && o.keys.includes(p.k))); await Store.save('choosing the screen time', [{ s: 'meta', put: { k: 'picks', v: v === 'screen' ? rest : [...rest, ...o.keys.map(k => ({ k, d: o.date, t: v }))] } }]); closeSheet(); redraw(); undoToast(v === 'screen' ? 'Any screen time.' : `${Q.tile(v).name} it is, same time limit.`); }); });
    sheet(`${Q.tile(o.tile).icon} ${o.title}`, [kinds && field('What kind', kinds), h('p.big2', null, `${dayName}, ${sayTime(o)}`), h('p', null, Q.who(o) + (o.split ? ', with one adult each' : '')), h('section.whybox', null, h('h3', null, 'Why here'), why.map(w => h('p', null, w)), h('p.sub', null, r.kind + (src ? '. Source: ' : '.'), src && h('a', { href: src[1], target: '_blank', rel: 'noopener noreferrer' }, src[0]))),
      !fixed && [h('h3', null, 'Want it somewhere else?'), field('Start time', input('time', o.start, v => start = v)), field('For', chips('For', [[false, 'Just ' + T.sayDate(o.date)], [true, `Every ${dayName}`]], false, v => { each = v; })), h('div.row', null, h('button.btn.main', { onclick: save(undefined, 'setting a time') }, 'Keep it at this time'), h('button.btn', { onclick: save(null, 'skipping ' + o.title) }, 'Skip it'), o.pinned && h('button.btn', { onclick: () => { each = !(State.meta.pins || []).some(p => p.n === o.need && o.keys.includes(p.k) && p.d === o.date); save('free', 'letting the app choose')(); } }, 'Let the app choose'))]]);
  }
  // For a device that had a schedule before the planner: keeps practices and appointments, drops the old routine.
  const routineOf = e => e.from_template && (!Q.tile(e.tile).big || e.tile === 'game-night');
  function turnOn() {
    const drop = State.events.filter(routineOf), stay = State.events.filter(e => !routineOf(e) && e.rule).map(e => ({ e, keep: true }));
    const go = once(() => guard(async () => { await Store.save('arranging the routine', [...drop, ...stay.filter(x => !x.keep).map(x => x.e)].map(e => ({ s: 'events', del: e.id })).concat([{ s: 'meta', put: { k: 'auto', v: true } }])); closeSheet(); redraw(); undoToast('Arranged. Tap anything to see why it is there.'); }));
    sheet('Arrange the routine for me', [h('p', null, `Practices and appointments stay put. ${drop.length ? 'The old routine goes away, and meals' : 'Meals'}, homework, one-on-one time, play, baths and reading are placed around them every day.`), stay.length ? h('h3', null, 'These stay. Untick any that are wrong.') : null, stay.map(x => h('div.titem.wide', null, check(`${Q.tile(x.e.tile).icon} ${Q.title(x.e)}`, true, v => x.keep = v), h('span.sub', null, `${WEEKDAYS.filter(([n]) => x.e.rule.days.includes(n)).map(([, s]) => s).join(', ')}, ${sayTime(x.e)}. ${Q.who(x.e)}`)))], [h('button.btn.main', { onclick: go }, 'Arrange it')]);
  }
  return { day, notes, explain, canMove, pinsWith, tryAt, goes, turnOn, routineOf };
})();
