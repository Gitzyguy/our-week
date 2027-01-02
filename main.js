'use strict';
// Raise BUILD here and V in sw.js together on every release.
const BUILD = 'v13';
const VIEWS = { today: todayView, week: weekView, season: Season.view, more: Settings.moreView, tiles: Settings.tilesView, routine: Settings.routineView, steps: Kid.stepsView, kid: Kid.view };
let view = 'week', hiddenAt = 0, drawnOn = null, drawnPick = null, away = false;
const first = () => Family.kid() ? 'kid' : Family.following() ? 'today' : 'week';
function redraw() {
  if (Family.kid() && !(Kid.full() && ['week', 'season'].includes(view))) view = 'kid'; const held = document.activeElement && document.activeElement.dataset.k;
  Drag.stop(); if (drawnOn && drawnOn !== T.today() && dayPick === drawnPick) weekStart = dayPick = null; // a new day starts on today
  const parts = VIEWS[view]().flat(3).filter(Boolean); drawnOn = T.today(); drawnPick = dayPick; $('view').className = 'v-' + view; $('view').replaceChildren(...parts); $('nav').hidden = view === 'kid' || Kid.full();
  if (held) { const el = [...document.querySelectorAll('[data-k]')].find(x => x.dataset.k === held); if (el) el.focus({ preventScroll: true }); }
  const tab = (v, icon, label) => h('button', { 'aria-current': view === v || (v === 'more' && ['tiles', 'routine', 'steps'].includes(view)) ? 'page' : null, onclick: () => { if (v === 'week') toToday(); go(v); } }, h('span', { 'aria-hidden': 'true' }, icon), label);
  $('nav').replaceChildren(tab('today', '☀️', 'Today'), tab('week', '📅', 'Week'), ...(Family.following() ? [] : [h('button.addbtn', { 'aria-label': 'Add an activity', onclick: () => Form.pickTile(view === 'today' ? T.today() : view !== 'week' ? T.today() : wide() ? null : shownDay()) }, '+')]), tab('season', '🏆', 'Season'), tab('more', '⚙️', 'More'));
}
// The phone's back button goes to the first page before it leaves the app.
addEventListener('popstate', () => { if (!away || history.state && history.state.away) return; away = false; toToday(); go(first()); });
function go(v) { if (v !== first() && !away && v !== view) { history.pushState({ away: 1 }, ''); away = true; } view = v; redraw(); scrollTo(0, 0); }
window.home = () => { Kid.reset(); go(first()); }; window.redraw = redraw; window.openSeason = () => go('season'); window.showWeek = d => { if (d) { showDay(d); kidFilter = null; } go('week'); };
(async () => {
  try { await Store.init(); } catch (e) { console.error(e); Boot.ready(); return $('view').replaceChildren(h('div.hello', null, h('h1', null, 'The app could not open its data'), h('p', null, e.message === 'newer' ? 'This device has data from a newer version of the app. Close the app fully and open it again to update.' : 'If this is a private browsing window, open it in a normal one. Otherwise close the app and open it again. Nothing was deleted.'))); }
  redraw(); Boot.ready(); Family.start(); Game.start(); Fields.start(); Maps.start(); Nudge.start();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  matchMedia('(min-width: 900px)').addEventListener('change', () => { if (!$('layer').firstChild) redraw(); });
  // Today's page keeps up with the clock. A new day redraws every page.
  setInterval(() => { Kid.idle(); if (!document.hidden && !$('layer').firstChild && !Drag.on() && (view === 'today' || view === 'kid' || drawnOn !== T.today())) redraw(); }, 60000);
  const sw = navigator.serviceWorker; if (!sw) return;
  let had = !!sw.controller, reg; sw.addEventListener('controllerchange', () => { if (had && Family.following() && !$('layer').firstChild) return location.reload(); if (had) toast('A new version is ready.', 'Use it now', () => location.reload()); had = true; });
  try { reg = await sw.register('sw.js', { updateViaCache: 'none' }); } catch (e) { console.error(e); }
  setInterval(() => { if (reg && !document.hidden) reg.update().catch(() => {}); }, 3600000); // an iPad that stays on gets updates too
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); return; } if (!$('layer').firstChild) { if (hiddenAt && Date.now() - hiddenAt > 15 * 60000) toToday(); redraw(); } if (reg) reg.update().catch(() => {}); });
})();
