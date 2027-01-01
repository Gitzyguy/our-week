'use strict';
// Raise BUILD here and V in sw.js together on every release.
const BUILD = 'v6';
const VIEWS = { today: todayView, week: weekView, more: Settings.moreView, tiles: Settings.tilesView, routine: Settings.routineView };
let view = 'week', drawnOn = null;
function redraw() {
  Drag.stop();
  const parts = VIEWS[view]().flat(3).filter(Boolean); drawnOn = T.today(); $('view').className = 'v-' + view; $('view').replaceChildren(...parts);
  const tab = (v, icon, label) => h('button', { 'aria-current': view === v || (v === 'more' && ['tiles', 'routine'].includes(view)) ? 'page' : null, onclick: () => go(v) }, h('span', { 'aria-hidden': 'true' }, icon), label);
  $('nav').replaceChildren(tab('today', '☀️', 'Today'), tab('week', '📅', 'Week'), h('button.addbtn', { 'aria-label': 'Add an activity', onclick: () => Form.pickTile(view === 'today' ? T.today() : view === 'week' && !wide() ? shownDay() : null) }, '+'), tab('more', '⚙️', 'More'));
}
function go(v) { view = v; redraw(); scrollTo(0, 0); }
window.redraw = redraw; window.showWeek = d => { if (d) { showDay(d); kidFilter = null; } go('week'); };
(async () => {
  try { await Store.init(); } catch (e) { console.error(e); Boot.ready(); return $('view').replaceChildren(h('div.hello', null, h('h1', null, 'The app could not open its data'), h('p', null, e.message === 'newer' ? 'This device has data from a newer version of the app. Close the app fully and open it again to update.' : 'If this is a private browsing window, open it in a normal one. Otherwise close the app and open it again. Nothing was deleted.'))); }
  redraw(); Boot.ready();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  matchMedia('(min-width: 900px)').addEventListener('change', () => { if (!$('layer').firstChild) redraw(); });
  // Today's page keeps up with the clock. A new day redraws every page.
  setInterval(() => { if (!document.hidden && !$('layer').firstChild && !Drag.on() && (view === 'today' || drawnOn !== T.today())) redraw(); }, 60000);
  const sw = navigator.serviceWorker; if (!sw) return;
  let had = !!sw.controller, reg; sw.addEventListener('controllerchange', () => { if (had) toast('A new version is ready.', 'Use it now', () => location.reload()); had = true; });
  try { reg = await sw.register('sw.js', { updateViaCache: 'none' }); } catch (e) { console.error(e); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (!$('layer').firstChild) redraw(); if (reg) reg.update().catch(() => {}); });
})();
