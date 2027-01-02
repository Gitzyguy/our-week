'use strict';
// Hold an item (or pull it with a mouse) to lift it. Up and down changes the time, another day moves it there.
const Drag = (() => {
  const HOLD = 350, SNAP = 15; let wait = null, d = null, quiet = 0, held = null;
  const mins = (el, k) => +el.dataset[k];
  // Turns a height on the page into a time, using where the other items of that day sit.
  function timeAt(box, y) {
    const pts = []; let end = null; for (const el of box.querySelectorAll('[data-s]')) { const r = el.getBoundingClientRect(); pts.push([r.top, mins(el, 's')]); if (!end || mins(el, 'e') >= end[1]) end = [r.bottom, mins(el, 'e')]; } if (end && end[0] > pts.at(-1)[0]) pts.push(end);
    if (!pts.length) return null; const a = pts[0], z = pts.at(-1);
    if (y <= a[0]) return a[1] - (a[0] - y); if (y >= z[0]) return z[1] + (y - z[0]);
    const i = pts.findIndex(p => p[0] > y), [y0, t0] = pts[i - 1], [y1, t1] = pts[i]; return t0 + (t1 - t0) * (y - y0) / (y1 - y0);
  }
  function watch(el, o, only) {
    if (readOnly()) return el;
    el.onpointerdown = e => {
      if (e.button || !e.isPrimary || d) return; drop(); const touch = e.pointerType !== 'mouse';
      wait = { el, o, only, x: e.clientX, y: e.clientY, touch, timer: touch ? setTimeout(lift, HOLD) : 0 };
    };
    el.oncontextmenu = e => { if (d || held || wait && wait.touch) return e.preventDefault(); if (Date.now() < quiet) return e.preventDefault(); e.preventDefault(); drop(); Form.menu(o); };
    el.ondragstart = e => e.preventDefault(); return el;
  }
  const drop = () => { if (wait) clearTimeout(wait.timer); wait = null; };
  function lift() {
    const { el, o, x, y, touch, only } = wait; drop(); if (only && !touch) return; quiet = Infinity;
    if (only) { held = { o, x, y }; if (navigator.vibrate) navigator.vibrate(15); return; }
    if (!Plan.canMove(o)) { const why = o.need === 'school' ? 'School times are set under More, Daily routine.' : o.need === 'along' ? 'This goes with the other child\'s activity. Move that one.' : 'This one follows the rest of the day, so it cannot be moved by hand.'; if (!touch) return toast(why); held = { o, why, x, y }; if (navigator.vibrate) navigator.vibrate(15); return; }
    const r = el.getBoundingClientRect(), label = h('span.ghosttime'), ghost = el.cloneNode(true); ghost.classList.add('ghost'); ghost.removeAttribute('data-s'); ghost.style.width = r.width + 'px'; ghost.append(label); document.body.append(ghost); el.classList.add('lifted'); document.body.classList.add('dragging');
    d = { el, o, box: el.closest('[data-date]'), ghost, label, dx: x - r.left, dy: y - r.top, x, y, to: null, from: [x, y], still: touch }; if (navigator.vibrate) navigator.vibrate(15); place(); roll();
  }
  function place() {
    const { o, ghost, label, x, y } = d, top = y - d.dy, over = document.elementsFromPoint(x, y).map(n => n.closest('[data-day],[data-date]')).find(Boolean), date = over && (over.dataset.day || over.dataset.date) || o.date;
    ghost.style.left = x - d.dx + 'px'; ghost.style.top = top + 'px'; document.querySelectorAll('.over').forEach(n => n !== over && n.classList.remove('over'));
    if (date !== o.date) { over.classList.add('over'); d.to = { date, start: o.start }; label.textContent = T.sayDay(date); return; }
    if (!o.start) { d.to = null; label.textContent = 'All day'; return; }
    const was = T.mins(o.start), len = T.mins(o.end) - was, raw = timeAt(d.box, top) ?? was, t = Math.abs(raw - was) < SNAP / 2 ? was : Math.max(300, Math.min(Math.floor((1439 - len) / SNAP) * SNAP, Math.round(raw / SNAP) * SNAP));
    d.to = t === was ? null : { date, start: T.clock(t) }; label.textContent = T.say(T.clock(t));
  }
  // Near the top or bottom edge the page scrolls by itself.
  function roll() { if (!d) return; const strip = document.querySelector('.strip'), a = strip && strip.offsetParent ? strip.getBoundingClientRect().bottom + 24 : 50, b = innerHeight - 110, n = d.y < a && d.y > a - 24 - (strip ? 0 : 60) ? -7 : d.y > b ? 7 : 0; if (n) { scrollBy(0, n); place(); } requestAnimationFrame(roll); }
  function stop() { drop(); if (!d) return null; const was = d; d = null; was.ghost.remove(); was.el.classList.remove('lifted'); document.body.classList.remove('dragging'); document.querySelectorAll('.over').forEach(n => n.classList.remove('over')); return was; }
  const far = (e, [x, y]) => Math.hypot(e.clientX - x, e.clientY - y) > 10, follow = e => { if (d) { if (far(e, d.from)) d.still = false; d.x = e.clientX; d.y = e.clientY; place(); } };
  addEventListener('pointermove', e => { if (!e.isPrimary) return; if (d) follow(e); else if (wait && Math.hypot(e.clientX - wait.x, e.clientY - wait.y) > (wait.touch ? 10 : 6)) wait.touch ? drop() : (lift(), follow(e)); });
  addEventListener('pointerup', e => { if (!e.isPrimary) return; if (quiet === Infinity) quiet = Date.now() + 400; follow(e); const was = stop(), h = held; held = null; if (h) return far(e, [h.x, h.y]) ? h.why && toast(h.why) : show(h.o, h.why); if (was && was.still) return show(was.o); if (was && was.to) Form.move(was.o, was.to.date, was.to.start); });
  // The tap a phone may send after the finger lifts must not land on the menu.
  let shown = 0; const show = (o, why) => { shown = Date.now(); Form.menu(o, why); };
  addEventListener('pointercancel', () => { if (quiet === Infinity) quiet = 0; held = null; stop(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
  // Letting go is not a tap, and a lifted item must not scroll the page.
  addEventListener('click', e => { if (Date.now() < quiet && (e.target.closest('.card,.srow') || Date.now() - shown < 300)) { e.stopPropagation(); e.preventDefault(); } quiet = 0; }, true);
  addEventListener('touchmove', e => { if (d && e.cancelable) e.preventDefault(); }, { passive: false });
  return { watch, stop, on: () => !!d, busy: () => !!d || Date.now() < quiet };
})();
