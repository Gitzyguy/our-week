'use strict';
// A repeating activity is one record: rule = { days, from, until, skip: [dates], changed: { date: fields } }.
// "orig" is the date the rule gives. A one-off change may show it on another date.
const Rep = (() => {
  const copy = o => JSON.parse(JSON.stringify(o)), same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const hits = (ev, d) => { const r = ev.rule; return d >= r.from && d <= r.until && r.days.includes(T.wd(d)) && !r.skip.includes(d); };
  const make = (ev, orig, date, extra) => { const { rule, ...base } = ev, o = { ...base, date, ...extra, ev, orig, key: ev.id + '@' + orig };
    // A one-off start can be left without a matching end when the whole series changes. An hour is used, so it can always be shown.
    if (!o.start) o.start = o.end = null; else if (!o.end || o.end <= o.start) o.end = T.clock(Math.min(1439, T.mins(o.start) + 60)); return o; };
  const order = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || '').localeCompare(b.start || '') || (a.end || '').localeCompare(b.end || '') || a.key.localeCompare(b.key);
  function list(events, from, to) {
    const out = [];
    for (const ev of events) {
      if (!ev.rule) { if (ev.date >= from && ev.date <= to) out.push(make(ev, ev.date, ev.date)); continue; }
      const r = ev.rule, a = r.from > from ? r.from : from, b = r.until < to ? r.until : to;
      for (let d = a; d <= b; d = T.add(d, 1)) if (hits(ev, d)) { const c = r.changed[d]; if (!c || !c.date) out.push(make(ev, d, d, c)); }
      for (const [d, c] of Object.entries(r.changed)) if (c.date && c.date >= from && c.date <= to && hits(ev, d)) out.push(make(ev, d, c.date, c));
    }
    return out.sort(order);
  }
  const first = ev => { for (let d = ev.rule.from; d <= ev.rule.until; d = T.add(d, 1)) if (hits(ev, d)) return d; return null; };
  // Day of the week counted from Monday, so a move stays inside its own week.
  const mon = d => (T.wd(d) + 6) % 7;
  // Changes the whole series. "orig" is the one that was tapped.
  function whole(ev, orig, patch, rule) {
    ev = copy(ev); const { date, ...fields } = patch, r = ev.rule, mine = r.changed[orig];
    Object.assign(ev, fields);
    if (mine) { for (const k of Object.keys(patch)) delete mine[k]; if (!Object.keys(mine).length) delete r.changed[orig]; }
    if (rule) Object.assign(r, rule);
    else if (date && date !== orig) {
      const step = mon(date) - mon(orig), was = T.wd(orig), now = T.wd(date), move = d => T.wd(d) === was ? T.add(d, step) : d, keep = new Set(); for (let d = r.from; d <= r.until; d = T.add(d, 1)) if (hits(ev, d)) keep.add(move(d));
      r.days = [...new Set(r.days.map(d => d === was ? now : d))].sort();
      r.skip = r.skip.map(move); r.changed = Object.fromEntries(Object.entries(r.changed).map(([k, v]) => [move(k), v]));
      // The first and last ones stay in, and no day is added that was not there before.
      const all = [...keep].sort(); if (all.length) { if (all[0] < r.from) r.from = all[0]; if (all.at(-1) > r.until) r.until = all.at(-1); }
      for (let d = r.from; d <= r.until; d = T.add(d, 1)) if (hits(ev, d) && !keep.has(d)) r.skip.push(d);
    }
    return ev;
  }
  function split(ev, orig) {
    const a = copy(ev), b = copy(ev), part = (o, f) => Object.fromEntries(Object.entries(o).filter(([k]) => f(k)));
    a.rule.until = T.add(orig, -1); a.rule.skip = a.rule.skip.filter(d => d < orig); a.rule.changed = part(a.rule.changed, d => d < orig);
    b.rule.from = orig; b.rule.skip = b.rule.skip.filter(d => d >= orig); b.rule.changed = part(b.rule.changed, d => d >= orig);
    return [a, b];
  }
  return {
    list, hits, same, copy, first,
    // scope: 'one', 'later' or 'all'. rule (optional) = { days, until }. Gives the records to save.
    edit(ev, orig, patch, scope, rule, newId) {
      if (!ev.rule) { const e = { ...copy(ev), ...patch }; if (rule) { e.rule = { from: e.date, skip: [], changed: {}, ...rule }; delete e.date; } return [e]; }
      if (scope === 'one') {
        const e = copy(ev), c = { ...e.rule.changed[orig], ...patch };
        for (const k of Object.keys(c)) if (k === 'date' ? c.date === orig : same(c[k], ev[k])) delete c[k];
        if (Object.keys(c).length) e.rule.changed[orig] = c; else delete e.rule.changed[orig];
        return [e];
      }
      const start = first(ev);
      if (scope === 'all' || !start || orig <= start) return [whole(ev, orig, patch, rule)];
      const [a, b] = split(ev, orig); b.id = newId; return [a, whole(b, orig, patch, rule)];
    },
    // Gives { put } with the record to save, or { del } with the id to remove.
    remove(ev, orig, scope) {
      if (!ev.rule || scope === 'all') return { del: ev.id };
      const e = copy(ev);
      if (scope === 'later') { const [a] = split(ev, orig); return first(a) ? { put: a } : { del: ev.id }; }
      e.rule.skip.push(orig); delete e.rule.changed[orig];
      return first(e) ? { put: e } : { del: ev.id };
    },
  };
})();
