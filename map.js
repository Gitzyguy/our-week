'use strict';
// Shows which field a game is on, and which side of it our family stands. The club's map and its rules come from a file in the
// family's private repository (job/maps.json), so no club, park or street is named here. North is always at the top.
const Maps = (() => {
  const NS = 'http://www.w3.org/2000/svg', str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => Number.isFinite(v) ? Math.max(-5000, Math.min(5000, v)) : 0, arr = v => Array.isArray(v) ? v : [], data = () => State.meta.maps || null; let busy = false;
  const s = (tag, at, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); e.append(...kids.filter(k => k != null)); return e; };
  const DIRS = ['north', 'south', 'east', 'west'], OPP = { ns: ['west', 'east'], ew: ['north', 'south'] };
  function clean(m) {
    if (!m || typeof m !== 'object') return null; const side = (q, big) => { const o = {}; for (const w of ['ns', 'ew']) { const r = q && q[w]; if (!r || !(big ? ['team', 'fans', 'home', 'away'] : ['home', 'away']).every(k => DIRS.includes(r[k])) || !OPP[w].includes(big ? r.fans : r.home)) return null; o[w] = big ? { team: r.team, fans: r.fans, home: r.home, away: r.away } : { home: r.home, away: r.away }; } return o; };
    const link = v => /^https:\/\//.test(v) ? str(v, 300) : '', boxes = v => arr(v).slice(0, 60).filter(Array.isArray).map(r => [str(r[0], 30), ...r.slice(1, 5).map(num)]).filter(r => r.length === 5 && r[3] > 0 && r[4] > 0);
    return { sport: /^[\w-]{1,40}$/.test(str(m.sport, 41)) ? m.sport : 'soccer-game', made: str(m.made, 80), source: link(m.source), guide: link(m.guide), small: side(m.sides && m.sides.small), big: side(m.sides && m.sides.big, true),
      parks: arr(m.parks).slice(0, 20).filter(p => p && str(p.name, 80) && arr(p.box).length === 4 && p.box[2] > 0 && p.box[3] > 0).map(p => ({ name: str(p.name, 80), match: arr(p.match).map(x => str(x, 60).toLowerCase()).filter(Boolean), box: p.box.map(num), marks: boxes(p.marks), roads: arr(p.roads).slice(0, 20).filter(Array.isArray).map(r => [str(r[0], 40), num(r[1]), num(r[2]), num(r[3])]), fields: boxes(p.fields) })) };
  }
  // The map changes about once a season, so once a day is plenty.
  async function look(force) {
    if (!Family.sending() || busy || !force && Date.now() - (State.meta.mapsAt || 0) < 864e5) return; busy = true;
    try { const m = clean(JSON.parse(await Family.file('job/maps.json', 'main'))); if (m) { await Store.set('maps', m); await Store.set('mapsAt', Date.now()); } } catch (e) { if (e.code && e.code !== 'offline') console.warn(e.message); } finally { busy = false; }
  }
  const mine = o => !!data() && Family.sending() && (o.tile === data().sport || o.tile === Feed.practiceOf(data().sport)), isGame = o => o.tile === data().sport;
  const parkIn = t => data().parks.find(p => p.match.some(w => t.toLowerCase().includes(w))), park = o => parkIn([o.place, o.field].join(' ')) || (o.place ? undefined : parkIn(o.notes || ''));
  // "Field 1C", "#8A" or "Field 4A", where 4A is the north half of field 4. The street address is never searched for a number.
  function spot(o, p) {
    for (const text of [o.field, o.place]) for (const m of (text || '').toUpperCase().matchAll(/(?:^|[^A-Z0-9])(\d{1,2})\s?-?\s?([A-H])?(?![A-Z0-9])/g)) {
      const full = p.fields.find(f => f[0] === m[1] + (m[2] || '')); if (full) return { id: full[0], r: full.slice(1), shape: full }; const whole = p.fields.find(f => f[0] === m[1]);
      if (whole && /[AB]/.test(m[2] || '')) { const [id, x, y, w, t] = whole, tall = t > w, b = m[2] === 'B'; return { id: id + m[2], r: tall ? [x, y + (b ? t / 2 : 0), w, t / 2] : [x + (b ? w / 2 : 0), y, w / 2, t], shape: whole }; }
    }
    return null;
  }
  // "at" is clear. "vs" is also what shows when nobody chose home or away, so it is only a good guess.
  // Some invites say it outright: "HOME - North or West side".
  const written = o => { const m = /^\s*(home|away)\b\s*(?:[-–\u2014:]\s*(?:north|south|east|west)|(?:game|side)\b|[-–\u2014:.!]?\s*$)/im.exec([o.title, o.notes].join('\n')); return m ? m[1].toLowerCase() : null; }, at = o => ((/ (at|vs)\.? /i.exec(o.title || '') || [])[1] || '').toLowerCase() === 'at';
  const sideOf = o => { const w = written(o); return o.side ? [o.side, true] : w ? [w, !(w === 'home' && at(o))] : at(o) ? ['away', true] : / vs\.? /i.test(o.title || '') ? ['home', false] : [null, false]; };
  function parkMap(p, at) {
    const [x, y, w, t] = p.box, svg = s('svg', { viewBox: p.box.join(' '), class: 'pmap', role: 'img', 'aria-label': at ? `Map of ${p.name} with field ${at.id} marked` : `Map of ${p.name}` }, s('rect', { x, y, width: w, height: t, fill: '#dfeccf' }));
    const words = (text, cx, cy, size, more) => { const e = s('text', { x: cx, y: cy, 'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...more }); e.textContent = text; return e; };
    for (const [n, a, b, c, d] of p.marks) svg.append(s('rect', { x: a, y: b, width: c, height: d, rx: 5, fill: '#cdd3da' }), words(n, a + c / 2, b + d / 2, 12, { fill: '#1c2430', ...(d > c * 1.4 || n.length * 6 > c && d > c ? { transform: `rotate(-90 ${a + c / 2} ${b + d / 2})` } : n.length * 6 > c ? { textLength: c - 4, lengthAdjust: 'spacingAndGlyphs' } : {}) }));
    for (const [n, a, b, turn] of p.roads) svg.append(words(n, a, b, 12, { fill: '#4a5663', 'font-style': 'italic', transform: `rotate(${turn} ${a} ${b})` }));
    for (const [n, a, b, c, d] of p.fields) { svg.append(s('rect', { x: a, y: b, width: c, height: d, fill: '#2f7d4b', stroke: '#fff', 'stroke-width': 2 })); if (!at || at.shape[0] !== n) svg.append(words(n, a + c / 2, b + d / 2, Math.min(24, d * .75), { fill: '#fff', 'font-weight': 700 })); }
    if (at) { const [a, b, c, d] = at.r; svg.append(s('rect', { x: a - 3, y: b - 3, width: c + 6, height: d + 6, rx: 4, fill: '#ffd35c', stroke: '#a31515', 'stroke-width': 5, class: 'here' }), words(at.id, a + c / 2, b + d / 2, Math.min(26, d * .8), { fill: '#1c2430', 'font-weight': 800 })); }
    return svg;
  }
  // One field from above, with our place filled in.
  function oneField(way, size, side) {
    const r = data()[size][way], tall = way === 'ns', W = tall ? 150 : 210, H = tall ? 210 : 150, X = 75, Y = 60, VW = W + 150, VH = H + 120, zones = [];
    const band = (dir, half) => { const q = { west: [X - 52, Y, 40, H], east: [X + W + 12, Y, 40, H], north: [X, Y - 42, W, 30], south: [X, Y + H + 12, W, 30] }[dir].slice(); if (half) { if (tall) { q[3] = H * .24; q[1] = Y + H / 2 - (half === 'north' ? H * .25 : -H * .01); } else { q[2] = W * .24; q[0] = X + W / 2 - (half === 'west' ? W * .25 : -W * .01); } } return q; };
    if (size === 'small') for (const k of ['home', 'away']) zones.push([band(r[k]), k === side ? 'US' : 'Other team', k === side]); else zones.push([band(r.fans), 'FAMILIES', true], ...['home', 'away'].map(k => [band(r.team, r[k]), k === side ? 'TEAM' : 'Other', k === side]));
    const svg = s('svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'pfield', role: 'img', 'aria-label': tell(way, size, side) }, s('rect', { x: X, y: Y, width: W, height: H, fill: '#2f7d4b', stroke: '#fff', 'stroke-width': 3 }), s('line', tall ? { x1: X, x2: X + W, y1: Y + H / 2, y2: Y + H / 2, stroke: '#fff', 'stroke-width': 2 } : { y1: Y, y2: Y + H, x1: X + W / 2, x2: X + W / 2, stroke: '#fff', 'stroke-width': 2 }), s('circle', { cx: X + W / 2, cy: Y + H / 2, r: 24, fill: 'none', stroke: '#fff', 'stroke-width': 2 }));
    const put = (text, x, y, size, turn, fill, bold) => { const e = s('text', { x, y, 'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill, 'font-weight': bold ? 800 : 400, ...(turn ? { transform: `rotate(-90 ${x} ${y})` } : {}) }); e.textContent = text; svg.append(e); };
    for (const g of tall ? [[X + W / 2 - 22, Y], [X + W / 2 - 22, Y + H - 14]] : [[X, Y + H / 2 - 22], [X + W - 14, Y + H / 2 - 22]]) svg.append(s('rect', { x: g[0], y: g[1], width: tall ? 44 : 14, height: tall ? 14 : 44, fill: 'none', stroke: '#fff', 'stroke-width': 2 }));
    for (const [q, text, us] of zones) { svg.append(s('rect', { x: q[0], y: q[1], width: q[2], height: q[3], rx: 5, fill: us ? '#ffd35c' : '#e3e7ec', stroke: us ? '#a31515' : '#8794a3', 'stroke-width': us ? 4 : 1.5 })); const turn = q[3] > q[2]; put(text, q[0] + q[2] / 2, q[1] + q[3] / 2, Math.min(us ? 22 : 15, (turn ? q[3] : q[2]) / (text.length * (us ? .86 : .68))), turn, '#1c2430', us); }
    put('N ↑', 24, 18, 18, false, '#1c2430', true); return svg;
  }
  const tell = (way, size, side) => { const r = data()[size][way]; return size === 'small' ? `Team and families: ${r[side].toUpperCase()} side.` : `Families: ${r.fans.toUpperCase()} side. Team: ${r.team} side, ${r[side]} half.`; };
  function open(o, back) {
    const p = park(o), at = p && spot(o, p), game = isGame(o), kid = o.who.length === 1 ? o.who[0] : 'all', [side, sure] = sideOf(o), size = (State.meta.sizes || {})[kid] || null, m = data(), way = at && (at.r[3] > at.r[2] ? 'ns' : 'ew'), again = now => open(now, back);
    const setSide = v => guard(async () => { const ev = Rep.edit(o.ev, o.orig, { side: v }, 'one', null, newId()); await Store.save('choosing home or away', ev.map(put => ({ s: 'events', put }))); redraw(); again(Q.between(o.date, o.date).find(x => x.key === o.key) || Q.between(o.date, o.date).find(x => x.tile === o.tile && x.start === o.start) || o); });
    const setSize = v => guard(async () => { await Store.set('sizes', { ...(State.meta.sizes || {}), [kid]: v }); again(o); }), ways = way ? [way] : ['ns', 'ew'], ready = game && side && size && m[size];
    sheet(at ? `Field ${at.id}` : 'Where to go', [h('p', null, h('b', null, Q.title(o)), h('br'), [T.sayDay(o.date), o.start && T.say(o.start), p ? p.name : o.place].filter(Boolean).join(', ')),
      game ? [field('We are', chips('We are', [['home', 'Home'], ['away', 'Away']], side, setSide)), side && !sure ? h('p.warn', null, written(o) ? 'The invite says home, but the title says "at". Check with the coach, then tap Home or Away.' : 'The schedule says "vs", which usually means home. Check with the coach, then tap Home or Away.') : null, field('Kind of game', chips('Kind of game', [['small', '4v4'], ['big', '9U and older']], size, setSize)),
        ...(ready ? [...ways.map(w => h('div', null, !way && h('h3', null, w === 'ns' ? 'If the goals are north and south' : 'If the goals are east and west'), h('p.big2', null, tell(w, size, side)), oneField(w, size, side))), h('p.sub', null, 'Stay off both ends, behind the goals. North is at the top, the same as on the park map.')] : [h('p', null, 'Choose both to see where to stand.')])] : null,
      p ? [h('h3', null, at ? `Field ${at.id} at ${p.name}` : p.name), !at && h('p.warn', null, 'This one has no field number that is on the map yet.'), parkMap(p, at), h('p.sub', null, `Drawn from ${m.made || 'the club\'s map'}. Not exactly to scale, and fields can change each season.`)] : h('p.warn', null, 'There is no map for this place yet.'),
      h('div.row', null, [[m.source, 'Club\'s field page ↗'], [m.guide, 'Club\'s side guide ↗']].filter(l => l[0]).map(([u, t]) => h('a.btn.sm.out', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t)))], [h('button.btn.main', { onclick: closeSheet }, 'Done')]);
  }
  const button = o => mine(o) ? h('button.btn.out', { onclick: e => { e.stopPropagation(); if (touched) return toast('Save your changes first, then open the map.'); open(o); } }, isGame(o) ? '🗺 Field map and our side' : '🗺 Field map') : null;
  return { sideOf, button, clean, look, mine, open, spot, start() { look(); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); } };
})();
