'use strict';
// h('button.big', { onclick }, 'text', child...) builds elements. Text is always plain text, never HTML.
function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' ');
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on') || k === 'value' || k === 'checked' || k === 'disabled') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat(3).filter(k => k != null && k !== false)); return el;
}
const $ = id => document.getElementById(id);
let toastT;
// acts: [[label, what it does]]
function say(msg, acts) { const t = $('toast'); t.replaceChildren(h('span', null, msg), ...(acts.length ? [h('div', null, acts.map(([label, fn]) => h('button', { onclick: () => { t.className = ''; fn(); } }, label)))] : [])); t.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => t.className = '', acts.length > 1 ? 12000 : acts.length ? 8000 : 5000); }
const toast = (msg, act, fn) => say(msg, act ? [[act, fn]] : []);
// Runs something that saves, and says plainly if it failed.
async function guard(fn) { try { return await fn(); } catch (e) { console.error(e); toast(/quota/i.test(e && e.name) ? 'This device is out of space, so that was not saved.' : (e && e.message) || 'That did not save. Please try again.'); } }
// A second tap while the first is still saving does nothing.
const once = fn => { let busy = false; return async () => { if (busy) return; busy = true; try { await fn(); } finally { busy = false; } }; };
const undoToast = msg => toast(msg, 'Undo', doUndo);
const doUndo = once(() => guard(async () => { const l = await Store.undo(); redraw(); toast(l ? 'Taken back: ' + l : 'Nothing to take back.'); await new Promise(r => setTimeout(r, 300)); }));
// Sheets. The phone's back button closes a sheet before it leaves the app.
// late: a new schedule arrived while a sheet was open, so the page behind it is drawn again on closing.
let opener = null, backStop = false, touched = false, late = false;
// Keeps a sheet in the part of the screen the keyboard leaves free, so Save is always in reach.
function clearKeyboard() {
  const shade = document.querySelector('.shade'), v = window.visualViewport; if (!shade || !v || v.scale > 1.05) return;
  shade.style.top = v.offsetTop + 'px'; shade.style.height = v.height + 'px';
  const el = document.activeElement; if (el && el.matches('.sheetbody input, .sheetbody textarea')) el.scrollIntoView({ block: 'nearest' });
}
if (window.visualViewport) for (const n of ['resize', 'scroll']) visualViewport.addEventListener(n, clearKeyboard);
// A tap on the dim part puts the keyboard away. If nothing was changed yet, it closes the sheet.
function tapOutside(e) { if (e.target !== e.currentTarget) return; if (typing) typing.blur(); else if (!touched) closeSheet(); }
let typing = null; // the browser takes the cursor out of a field before the tap arrives, so it is noted first
addEventListener('pointerdown', () => { const el = document.activeElement; typing = el && el.matches('input:not([type=checkbox]), textarea') ? el : null; }, true);
function sheet(title, kids, foot) {
  const layer = $('layer'); if (!layer.firstChild) opener = document.activeElement;
  const box = h('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, h('div.sheettop', null, h('h2', null, title), h('button.x', { 'aria-label': 'Close', onclick: closeSheet }, '✕')), h('div.sheetbody', null, kids), foot && h('div.sheetfoot', null, foot));
  $('toast').className = ''; touched = false; layer.replaceChildren(h('div.shade', { onclick: tapOutside }, box)); clearKeyboard();
  box.oninput = () => { touched = true; }; box.querySelector('.sheetbody').addEventListener('click', e => { if (e.target.closest('button') && box.isConnected) touched = true; });
  // The keyboard's own Done or Enter key saves.
  box.onkeydown = e => { const go = box.querySelector('.sheetfoot .main'); if (e.key === 'Enter' && !e.isComposing && e.target.matches('input[type=text], input[type=number]') && go) { e.preventDefault(); e.target.blur(); go.click(); } }; $('app').inert = true; box.focus({ preventScroll: true });
  if (!backStop) { history.pushState({ sheet: 1 }, ''); backStop = true; }
  return box;
}
function closeSheet() { touched = false; $('layer').replaceChildren(); $('app').inert = false; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; if (late) { late = false; redraw(); } }
addEventListener('popstate', () => { backStop = false; if (!$('layer').firstChild) return; if (touched) { history.pushState({ sheet: 1 }, ''); backStop = true; return toast('Not saved yet. Tap Save, or ✕ to leave without saving.'); } closeSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && $('layer').firstChild) closeSheet(); });
// Buttons in a sheet that opened under the finger wait a moment, so a double tap cannot press them.
const settle = (box, sel) => { const l = [...box.querySelectorAll(sel)]; l.forEach(b => b.disabled = true); setTimeout(() => l.forEach(b => b.disabled = false), 400); return box; };
const ask = (title, text, choices) => settle(sheet(title, [text && h('p', null, text), h('div.stack', null, choices.map(([label, fn, cls]) => h('button.btn' + (cls ? '.' + cls : ''), { onclick: () => { closeSheet(); if (fn) guard(fn); } }, label)))]), '.stack button');
// A row of buttons to choose from. options: [[value, label]]. With "many", any number can be on.
function chips(label, options, value, set, many) {
  const row = h('div.chips', { role: 'group', 'aria-label': label }), on = v => many ? value.includes(v) : value === v;
  const draw = () => { [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', on(options[i][0]))); };
  row.append(...options.map(([v, text, extra]) => h('button.chip', { 'aria-label': extra, onclick: () => { const r = many ? (on(v) ? value.filter(x => x !== v) : [...value, v]) : v; const forced = set(r); value = forced === undefined ? r : forced; draw(); } }, text)));
  row.pick = v => { value = v; draw(); }; draw(); return row;
}
let fieldNo = 0;
const field = (label, el) => { if (el.matches('input,select,textarea')) { el.id = 'f' + ++fieldNo; return h('div.field', null, h('label', { for: el.id }, label), el); } return h('div.field', null, h('div.label', { 'aria-hidden': 'true' }, label), el); };
const input = (type, value, set, more) => h('input', { type, value: value ?? '', oninput: e => set(e.target.value), ...more });
const select = (options, value, set) => { const s = h('select', { onchange: e => set(e.target.value) }, options.map(([v, t]) => h('option', { value: v }, t))); s.value = value; return s; };
const check = (label, on, set) => h('label.check', null, h('input', { type: 'checkbox', checked: on, onchange: e => set(e.target.checked) }), h('span', null, label));
const badge = o => o.who.includes('family') ? h('span.who.fam', { title: 'Family', 'aria-label': 'Family' }, '★') : o.who.map(id => Q.person(id)).filter(Boolean).map(p => h('span.who.' + (Q.kids().indexOf(p) % 2 ? 'k2' : 'k1'), { title: p.name, 'aria-label': p.name }, p.mark || p.name.slice(0, 1)));
const sayTime = (o, short) => !o.start ? 'All day' : T.say(o.start, short) + (o.end ? ' to ' + T.say(o.end, short) : '');
const STATUS = [['on', 'On'], ['changed', 'Changed'], ['cancelled', 'Cancelled'], ['rained', 'Rained out']];
const statusWord = o => ({ changed: 'Changed', cancelled: 'Cancelled', rained: 'Rained out' })[o.status];
// One row of a menu: a picture, a bold name, and a few words under it.
const menuLine = (icon, color, t, fn, sub) => h('button.line.grow.menu', { onclick: fn }, h('span.dot.c-' + color, { 'aria-hidden': 'true' }, icon), h('span.grow2', null, h('b', null, t), sub && h('span.sub', null, sub)), h('span.go', { 'aria-hidden': 'true' }, '›'));
// Which side of a two-sided basketball jersey to wear: the one chosen by hand, or else by home or away. Nothing if neither is known.
const jerseyOf = o => { if (o.jersey) return o.jersey; if (o.tile !== 'basketball-game') return ''; const [side, sure] = Maps.sideOf(o), home = State.meta.homeJersey === 'color' ? 'color' : 'white'; return !side || !sure ? '' : side === 'home' ? home : home === 'white' ? 'color' : 'white'; };
const wears = o => ({ white: 'Wear the white side', color: 'Wear the color side' })[jerseyOf(o)] || '';
