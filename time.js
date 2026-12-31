'use strict';
// Dates are '2027-01-04' and times are '17:30', always as read on a clock in ZONE.
// Date sums use whole days, so a clock change can never move an activity.
const ZONE = 'America/Chicago';
const T = (() => {
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p2 = n => String(n).padStart(2, '0'), num = d => Date.parse(d + 'T00:00:00Z') / 864e5, day = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), clock = m => p2(m / 60 | 0) + ':' + p2(m % 60);
  const makers = {};
  // The clock reading in a zone at one exact moment.
  const local = (ms, zone = ZONE) => {
    const f = makers[zone] ||= new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const o = {}; for (const x of f.formatToParts(ms)) o[x.type] = x.value;
    return { date: `${o.year}-${o.month}-${o.day}`, time: `${o.hour}:${o.minute}` };
  };
  const asUtc = (date, time) => Date.parse(`${date}T${time}:00Z`), offset = (ms, zone) => { const l = local(ms, zone); return asUtc(l.date, l.time) - Math.floor(ms / 6e4) * 6e4; };
  // The exact moment of a clock reading. A time skipped in spring moves on an hour, a time that happens twice in fall means the first.
  const moment = (date, time, zone = ZONE) => {
    const want = asUtc(date, time), a = want - offset(want, zone), b = want - offset(a, zone);
    const ok = ms => { const l = local(ms, zone); return l.date === date && l.time === time; };
    return ok(a) ? a : ok(b) ? b : a;
  };
  return {
    DAYS, MONTHS, mins, clock, local, moment,
    isDate: d => typeof d === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(d) && !isNaN(num(d)) && day(num(d)) === d,
    isTime: t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
    now: () => local(Date.now()), today: () => local(Date.now()).date,
    add: (d, n) => day(num(d) + n), diff: (a, b) => num(b) - num(a), wd: d => (num(d) + 4) % 7,
    monday: d => day(num(d) - (num(d) + 3) % 7),
    shift(date, time, n, zone) { return local(moment(date, time, zone) + n * 6e4, zone); },
    // '5:30 PM', or '5:30' for tight places
    say(t, short) { const m = mins(t), hr = (m / 60 | 0) % 12 || 12, s = `${hr}:${p2(m % 60)}`; return short ? s : s + (m < 720 ? ' AM' : ' PM'); },
    sayDate(d, year) { return `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8)}` + (year ? `, ${d.slice(0, 4)}` : ''); },
    sayDay: d => DAYS[(num(d) + 4) % 7],
    len(n) { return n < 60 ? `${n} min` : n % 60 ? `${n / 60 | 0} h ${n % 60} min` : `${n / 60} h`; },
  };
})();
