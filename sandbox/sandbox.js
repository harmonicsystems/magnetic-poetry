// Feel sandbox: try gestures, motion and border cues for word tiles before they go in the app.
// Self-contained on purpose: it reads ../data/words.json but shares no code with js/app.js,
// so the app can change freely. Settings live in localStorage "mp-sandbox".

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

// ---------- the switcher

const CHOICES = {
  hold: { label: 'Hold', opts: { lift: 'Lift', squish: 'Squish & pop', ring: 'Ring fills', wobble: 'Wobble' } },
  select: { label: 'Selected', opts: { ring: 'Ring', breathe: 'Breathe', trace: 'Trace', corners: 'Corners' } },
  swap: { label: 'Swap', opts: { flip: 'Flip', morph: 'Morph', drop: 'Drop in', fade: 'Fade' } },
  settle: { label: 'Settle', opts: { spring: 'Spring', smooth: 'Smooth', snap: 'Snap' } },
  done: { label: 'Line full', opts: { wave: 'Wave', glint: 'Glint', none: 'Nothing' } },
  sugg: { label: 'Neighbors', opts: { sheet: 'Sheet', inline: 'Under the line' } },
  count: { label: 'Count', opts: { number: 'Colour the number', edge: 'Colour the line', off: 'Hide' } },
};
const KEY = 'mp-sandbox';
const DEFAULTS = { hold: 'lift', select: 'ring', swap: 'flip', settle: 'spring', done: 'wave', sugg: 'sheet', count: 'number', holdMs: 400, buzz: false };
const F = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
const canBuzz = 'vibrate' in navigator;

const SETTLE = {
  spring: { duration: 460, easing: 'cubic-bezier(.3, 1.45, .55, 1)' },
  smooth: { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' },
  snap: { duration: 140, easing: 'ease-out' },
};
const settle = () => SETTLE[F.settle];

let tab = 'hold';

function applyFeels() {
  Object.keys(CHOICES).forEach(k => { document.body.dataset[k] = F[k]; });
  document.documentElement.style.setProperty('--hold', F.holdMs + 'ms');
  localStorage.setItem(KEY, JSON.stringify(F));
}

/** Two rows: which feel, then its choices. Small enough to leave the poem and tray room. */
function renderFeels() {
  $('#tabs').replaceChildren(...[...Object.entries(CHOICES).map(([k, c]) => [k, c.label]), ['timing', 'Timing']].map(([k, label]) => {
    const b = el('button', { type: 'button', textContent: label });
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', tab === k);
    b.onclick = () => { tab = k; renderFeels(); };
    return b;
  }));
  let kids;
  if (tab === 'timing') {
    const range = el('input', { type: 'range', min: 200, max: 800, step: 50, value: F.holdMs });
    const out = el('output', { textContent: `hold ${F.holdMs} ms` });
    range.oninput = () => { F.holdMs = +range.value; out.textContent = `hold ${F.holdMs} ms`; applyFeels(); };
    const buzz = el('button', { type: 'button', textContent: canBuzz ? (F.buzz ? 'Vibrate on' : 'Vibrate off') : 'No vibrate here', disabled: !canBuzz });
    buzz.setAttribute('aria-pressed', canBuzz && F.buzz);
    buzz.onclick = () => { F.buzz = !F.buzz; applyFeels(); renderFeels(); buzzOnce(); };
    kids = [range, out, buzz];
  } else {
    kids = Object.entries(CHOICES[tab].opts).map(([v, name]) => {
      const b = el('button', { type: 'button', textContent: name });
      b.setAttribute('aria-pressed', F[tab] === v);
      b.onclick = () => { F[tab] = v; applyFeels(); renderFeels(); render(); if (tab === 'done') demoDone(); log(`${CHOICES[tab].label}: ${name}`); };
      return b;
    });
  }
  $('#seg').replaceChildren(...kids);
}

const buzzOnce = (ms = 8) => { if (F.buzz && canBuzz) navigator.vibrate(ms); };
const log = s => { $('#log').textContent = s; };

// ---------- words

let WORDS = [], BY = {}, GLUE = [];
const TARGET = [5, 7, 5];

function guessSyllables(w) {
  const s = w.toLowerCase().replace(/[^a-z]/g, '');
  let n = (s.match(/[aeiouy]+/g) || []).length;
  if (n > 1 && /[^aeiouy]e$/.test(s) && !/[^aeiouy]le$/.test(s)) n -= 1;
  return Math.max(1, n);
}
const syl = w => BY[w]?.syl ?? guessSyllables(w);
const show = w => (w === 'i' ? 'I' : w);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const firstSound = r => r.ph.split(' ')[0].replace(/\d/, '');

function neighbors(w) {
  const e = BY[w];
  if (!e) return [];
  const r = e.r;
  const rows = WORDS.filter(x => x.tier <= 2 && x !== r && !x.topics.glue);
  const forms = [r.w, ...Object.values(r.forms || {}).map(f => f.w)].filter(x => x !== w);
  const group = r.topics.music;
  return [
    ['Form', forms],
    ['Rhymes', Object.values(BY).filter(c => c.r.tier <= 2 && c.r !== r && c.rhyme === e.rhyme).map(c => c.w)],
    ['Starts alike', shuffle(rows.filter(x => firstSound(x) === firstSound(r))).map(x => x.w)],
    [group ? `More ${group}` : '', group ? shuffle(rows.filter(x => x.topics.music === group)).map(x => x.w) : []],
  ].map(([n, l]) => [n, [...new Set(l)].slice(0, 8)]).filter(([n, l]) => n && l.length);
}

// ---------- state

let nextId = 1;
const T = {};                         // id -> { id, w }
const P = { lines: [[], [], []], tray: [], active: 0, sel: null };
const tile = w => { const t = { id: 't' + nextId++, w }; T[t.id] = t; return t.id; };
const lineSyl = i => P.lines[i].reduce((n, id) => n + syl(T[id].w), 0);

function deal() {
  const pool = shuffle(WORDS.filter(r => r.tier <= 2 && r.topics.music)).slice(0, 22);
  P.tray = pool.map(r => tile(r.w));
}

// ---------- rendering, with FLIP so every move glides

let gap = null;      // { line, index, width } while something is lifted
let flash = null;    // { id, oldW } after a swap
let fresh = new Map(); // id -> rect a new tile should fly in from

function tileEl(id, extra = '') {
  const t = T[id];
  const b = el('button', { type: 'button', className: 'tile ' + extra }, show(t.w), el('sub', { textContent: syl(t.w) }));
  b.dataset.id = id;
  b.dataset.tap = 'tile';
  if (P.sel === id) b.classList.add('sel');
  return b;
}

function render() {
  const lines = P.lines.map((ids, i) => {
    const n = lineSyl(i), want = TARGET[i];
    const kids = ids.map(id => tileEl(id));
    if (gap?.line === i) kids.splice(gap.index, 0, el('span', { className: 'gap', style: `width:${gap.width}px` }));
    if (!kids.length) kids.push(el('span', { className: 'hint', textContent: i === P.active ? 'Words land here' : '' }));
    const line = el('div', { className: 'line' + (i === P.active ? ' active' : '') + (n === want ? ' met' : n > want ? ' over' : '') },
      ...kids, el('span', { className: 'count', textContent: `${n} of ${want}` }));
    line.dataset.line = i;
    const out = [line];
    if (F.sugg === 'inline' && P.sel && ids.includes(P.sel)) out.push(strip(P.sel));
    return out;
  }).flat();
  $('#poem').replaceChildren(...lines);
  $('#kit').replaceChildren(...P.tray.map(id => tileEl(id)));
  renderSheet();
}

function chip(w) {
  const b = el('button', { type: 'button', className: 'tile' }, show(w), el('sub', { textContent: syl(w) }));
  b.dataset.tap = 'chip';
  b.dataset.w = w;
  return b;
}

function strip(id) {
  const fams = neighbors(T[id].w);
  if (!fams.length) return el('div', { className: 'strip' }, el('h3', { textContent: 'No neighbors for a typed word yet' }));
  return el('div', { className: 'strip' }, ...fams.flatMap(([name, list]) => [el('h3', { textContent: name }), ...list.map(chip)]));
}

function renderSheet() {
  const sh = $('#sheet');
  const on = F.sugg === 'sheet' && P.sel && T[P.sel];
  sh.classList.toggle('open', !!on);
  if (!on) return;
  const w = T[P.sel].w;
  const done = el('button', { type: 'button', textContent: 'Done' });
  done.onclick = () => { P.sel = null; update(); };
  const fams = neighbors(w);
  sh.replaceChildren(
    el('div', { className: 'sheet-head' }, el('h2', { textContent: show(w) }), el('p', { textContent: 'Tap to swap · hold to pull out a copy' }), done),
    ...(fams.length ? fams.map(([name, list]) => el('div', { className: 'fam' }, el('h3', { textContent: name }), el('div', { className: 'chips' }, ...list.map(chip))))
      : [el('p', { className: 'note', textContent: 'No neighbors for this word yet.' })]));
}

const rects = () => new Map([...document.querySelectorAll('#poem [data-id], #kit [data-id]')].map(e => [e.dataset.id, e.getBoundingClientRect()]));

/** Change the state, re-render, and glide every tile from where it was to where it is. */
function update(mutate = () => {}) {
  const before = rects();
  const doneBefore = P.lines.map((_, i) => lineSyl(i) === TARGET[i]);
  mutate();
  render();
  const s = settle();
  for (const e of document.querySelectorAll('#poem [data-id], #kit [data-id]')) {
    const id = e.dataset.id, a = e.getBoundingClientRect();
    const b = before.get(id) || fresh.get(id);
    if (flash?.id === id) { swapAnim(e, flash.oldW, a.width); continue; }
    if (!b) continue;
    const dx = b.left - a.left, dy = b.top - a.top;
    if (Math.abs(dx) < .5 && Math.abs(dy) < .5) continue;
    e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], s);
  }
  flash = null;
  fresh.clear();
  P.lines.forEach((_, i) => { if (!doneBefore[i] && lineSyl(i) === TARGET[i]) lineDone(i, s.duration); });
}

function swapAnim(e, oldW, newW) {
  const d = { duration: 380, easing: 'cubic-bezier(.2, .8, .2, 1)' };
  if (F.swap === 'flip') e.animate([{ transform: 'perspective(240px) rotateX(-90deg)' }, { transform: 'none' }], { ...d, easing: 'cubic-bezier(.3, 1.4, .6, 1)' });
  if (F.swap === 'fade') e.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], d);
  if (F.swap === 'drop') e.animate([{ transform: 'translateY(-18px)', opacity: 0 }, { transform: 'translateY(2px)', opacity: 1, offset: .7 }, { transform: 'none' }], { ...d, duration: 420 });
  if (F.swap === 'morph') {
    e.animate([{ width: oldW + 'px' }, { width: newW + 'px' }], { ...d, duration: 300 });
    e.animate([{ color: 'transparent' }, { color: 'transparent', offset: .35 }, { color: 'var(--ink)' }], { ...d, duration: 420 });
  }
  buzzOnce(6);
}

function lineDone(i, delay = 0) {
  if (F.done === 'none') return;
  const tiles = document.querySelectorAll(`.line[data-line="${i}"] [data-id]`);
  tiles.forEach((t, k) => {
    const opt = { duration: 520, delay: delay * .6 + k * 70, easing: 'ease-in-out' };
    if (F.done === 'wave') t.animate([{ transform: 'none' }, { transform: 'translateY(-6px)' }, { transform: 'none' }], opt);
    if (F.done === 'glint') t.animate([{ boxShadow: '0 1px 0 var(--edge)' }, { boxShadow: '0 0 0 2px var(--accent), 0 0 14px color-mix(in srgb, var(--accent) 45%, transparent)' }, { boxShadow: '0 1px 0 var(--edge)' }], opt);
  });
  buzzOnce(12);
}

function demoDone() {
  const i = P.lines.findIndex(ids => ids.length);
  if (i >= 0) lineDone(i);
}

// ---------- taps

function onTap(e) {
  const kind = e.dataset.tap;
  if (kind === 'glue') {
    const id = tile(e.dataset.w);
    fresh.set(id, e.getBoundingClientRect());
    log(`tap "${e.dataset.w}" → placed in line ${P.active + 1}`);
    return update(() => P.lines[P.active].push(id));
  }
  if (kind === 'chip') {
    if (!P.sel) return;
    const t = T[P.sel], old = t.w;
    flash = { id: t.id, oldW: document.querySelector(`[data-id="${t.id}"]`).getBoundingClientRect().width };
    log(`swap ${old} → ${e.dataset.w}`);
    return update(() => { t.w = e.dataset.w; });
  }
  const id = e.dataset.id;
  const inTray = P.tray.includes(id);
  if (inTray) {
    log(`tap "${T[id].w}" → placed in line ${P.active + 1}`);
    return update(() => { P.tray.splice(P.tray.indexOf(id), 1); P.lines[P.active].push(id); });
  }
  log(P.sel === id ? `tap "${T[id].w}" again → closed` : `tap "${T[id].w}" → neighbors`);
  update(() => { P.sel = P.sel === id ? null : id; });
}

// ---------- hold, lift, drag, drop

let G = null;   // the gesture under way

// Touch drives touch, the pointer drives the mouse. Pointer events alone cancel the moment a
// browser starts to scroll, and a lifted tile must be able to stop the scroll instead.
let quietUntil = 0;   // swallow the click a browser sends after a drag ends

function start(target, x, y, pid) {
  const e = target.closest?.('[data-tap]');
  if (!e || G) return false;
  G = { e, x, y, t0: performance.now(), pid, lifted: false, inPoem: !!e.closest('#poem') };
  e.classList.add('pressing');
  G.timer = setTimeout(lift, F.holdMs);
  return true;
}
function move(x, y) {
  if (!G.lifted) { if (Math.hypot(x - G.x, y - G.y) > 10) cancel(); return; }
  moveGhost(x, y);
}
function end(x, y) {
  quietUntil = performance.now() + 400;
  if (G.lifted) return drop(x, y);
  const g = G;
  cancel();
  onTap(g.e);
}

document.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'touch' && ev.button === 0) start(ev.target, ev.clientX, ev.clientY, 'mouse'); });
document.addEventListener('pointermove', ev => { if (G?.pid === 'mouse' && ev.pointerType !== 'touch') move(ev.clientX, ev.clientY); });
document.addEventListener('pointerup', ev => { if (G?.pid === 'mouse' && ev.pointerType !== 'touch') end(ev.clientX, ev.clientY); });

const touch = (ev, id) => [...ev.changedTouches].find(t => t.identifier === id);
// Lifting re-renders the board, which takes the touched element out of the page. Its touch
// events keep going to that element but no longer bubble, so listen on the element itself.
function onTouchMove(ev) {
  const t = G && touch(ev, G.pid);
  if (!t) return;
  // While a tile is up the page must not scroll. Poem tiles never scroll anything anyway.
  if ((G.lifted || G.inPoem) && ev.cancelable) ev.preventDefault();
  move(t.clientX, t.clientY);
}
function onTouchEnd(ev) {
  const t = G && touch(ev, G.pid);
  if (!t) return;
  if (ev.cancelable) ev.preventDefault();   // no synthetic click: the tap is handled here
  if (ev.type === 'touchcancel') { if (G.lifted) drop(G.lx, G.ly); else cancel(); }
  else end(t.clientX, t.clientY);
}
document.addEventListener('touchstart', ev => {
  if (ev.touches.length > 1) { if (G && !G.lifted) cancel(); return; }
  const t = ev.changedTouches[0];
  if (!start(ev.target, t.clientX, t.clientY, t.identifier)) return;
  const node = ev.target, opt = { passive: false };
  node.addEventListener('touchmove', onTouchMove, opt);
  node.addEventListener('touchend', onTouchEnd, opt);
  node.addEventListener('touchcancel', onTouchEnd, opt);
  G.off = () => ['touchmove', 'touchend', 'touchcancel'].forEach(k => node.removeEventListener(k, k === 'touchmove' ? onTouchMove : onTouchEnd, opt));
}, { passive: true });
document.addEventListener('contextmenu', ev => { if (ev.target.closest('[data-tap]')) ev.preventDefault(); });

document.addEventListener('click', ev => {
  if (performance.now() < quietUntil && ev.target.closest('#poem, #tray')) return;
  if (ev.target.closest('[data-tap], #sheet, #feels, button')) return;
  const line = ev.target.closest('.line');
  if (line) { P.active = +line.dataset.line; log(`tap line ${P.active + 1} → active`); return update(); }
  if (P.sel) { P.sel = null; update(); }
});

function cancel() {
  clearTimeout(G.timer);
  G.off?.();
  G.e.classList.remove('pressing');
  G = null;
}

function lift() {
  const { e } = G;
  const r = e.getBoundingClientRect();
  e.classList.remove('pressing');
  G.lifted = true;
  G.lx = G.x; G.ly = G.y;
  G.rect = r;
  G.held = Math.round(performance.now() - G.t0);
  buzzOnce(10);

  // What is being carried: a placed or tray tile, or a new copy of a small word or a neighbor.
  const kind = e.dataset.tap;
  if (kind === 'tile') G.id = e.dataset.id;
  else G.id = tile(e.dataset.w), G.copy = true;
  G.origin = kind === 'chip' ? P.sel : null;

  const ghost = el('div', { id: 'ghost' });
  const face = e.cloneNode(true);
  face.classList.remove('sel', 'pressing');
  face.style.width = r.width + 'px';
  ghost.append(face);
  document.body.append(ghost);
  G.ghost = ghost;
  placeGhost(0, 0);
  if (kind === 'chip') $('#sheet').classList.add('dragging');

  // A tile that was on the board leaves a gap where it was, so nothing jumps until you move.
  const from = P.lines.findIndex(ids => ids.includes(G.id));
  update(() => {
    if (from >= 0) { gap = { line: from, index: P.lines[from].indexOf(G.id), width: r.width }; P.lines[from].splice(gap.index, 1); }
    else if (P.tray.includes(G.id)) P.tray.splice(P.tray.indexOf(G.id), 1);
    if (G.id === P.sel) P.sel = null;
  });
  G.target = from >= 0 ? { ...gap } : null;
  log(`hold ${G.held} ms → lifted "${T[G.id].w}"${G.origin ? ' (a copy)' : ''}`);
}

function placeGhost(dx, dy) {
  G.ghost.style.transform = `translate(${G.rect.left + dx}px, ${G.rect.top + dy}px)`;
}

function moveGhost(x, y) {
  G.lx = x; G.ly = y;
  placeGhost(x - G.x, y - G.y);
  if (Math.hypot(x - G.x, y - G.y) > 14) G.moved = true;
  const t = targetAt(x, y);
  const same = (t && G.target && t.line === G.target.line && t.index === G.target.index) || (!t && !G.target);
  if (same) return;
  G.target = t;
  update(() => { gap = t ? { ...t, width: G.rect.width } : null; });
}

/** Where a tile let go at (x, y) would land: a line and a place in it, or null for the tray. */
function targetAt(x, y) {
  const lines = [...document.querySelectorAll('.line')];
  const tray = $('#tray').getBoundingClientRect();
  let best = null, dist = Infinity;
  lines.forEach(l => {
    const r = l.getBoundingClientRect();
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < dist) { dist = d; best = l; }
  });
  if (!best || (y > tray.top + 10)) return null;
  const tiles = [...best.querySelectorAll('[data-id]')];
  let index = tiles.length;
  for (let k = 0; k < tiles.length; k++) {
    const r = tiles[k].getBoundingClientRect();
    if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) { index = k; break; }
  }
  return { line: +best.dataset.line, index };
}

function drop() {
  const g = G;
  g.off?.();
  G = null;
  $('#sheet').classList.remove('dragging');
  let t = g.target;
  // A neighbor held and let go without moving lands right after the word it came from.
  if (g.origin && !g.moved) {
    const line = P.lines.findIndex(ids => ids.includes(g.origin));
    if (line >= 0) t = { line, index: P.lines[line].indexOf(g.origin) + 1 };
  }
  const glueCopy = !t && !g.origin && GLUE.includes(T[g.id].w);   // a small word dropped on the tray just goes away
  update(() => {
    gap = null;
    if (glueCopy) return;
    if (t) { P.lines[t.line].splice(t.index, 0, g.id); P.active = t.line; }
    else P.tray.unshift(g.id);
    if (g.origin) P.sel = null;
  });
  const dest = document.querySelector(`[data-id="${g.id}"]`);
  log(`drop → ${glueCopy ? 'put back' : t ? `line ${t.line + 1}, place ${t.index + 1}` : 'tray'}${g.origin && !g.moved ? ' (beside its word)' : ''}`);
  const face = g.ghost.firstChild;
  const now = g.ghost.getBoundingClientRect();
  if (!dest) {
    g.ghost.animate([{ opacity: 1 }, { opacity: 0, transform: g.ghost.style.transform + ' scale(.8)' }], { duration: 180 }).onfinish = () => g.ghost.remove();
    return;
  }
  dest.classList.add('hidden');
  const end = dest.getBoundingClientRect();
  const s = settle();
  face.style.animation = 'none';
  face.animate([{ transform: getComputedStyle(face).transform === 'none' ? 'none' : getComputedStyle(face).transform, boxShadow: getComputedStyle(face).boxShadow },
    { transform: 'none', boxShadow: '0 1px 0 var(--edge)' }], s);
  g.ghost.animate([{ transform: `translate(${now.left}px, ${now.top}px)` }, { transform: `translate(${end.left}px, ${end.top}px)` }], s)
    .onfinish = () => { dest.classList.remove('hidden'); g.ghost.remove(); };
  g.ghost.style.transform = `translate(${end.left}px, ${end.top}px)`;
  buzzOnce(6);
}

// ---------- buttons and start

$('#clear').onclick = () => { log('clear lines'); update(() => { P.lines.forEach(ids => P.tray.unshift(...ids.filter(id => !GLUE.includes(T[id].w)))); P.lines = [[], [], []]; P.sel = null; }); };
$('#redeal').onclick = () => { log('new words'); update(() => deal()); };

const res = await fetch('../data/words.json');
WORDS = await res.json();
for (const r of WORDS) {
  BY[r.w] = { w: r.w, r, syl: r.syl, rhyme: r.rhyme };
  for (const f of Object.values(r.forms || {})) BY[f.w] ??= { w: f.w, r, syl: f.syl, rhyme: f.rhyme };
}
GLUE = WORDS.filter(r => r.topics.glue).sort((a, b) => a.n - b.n).map(r => r.w);
$('#glue').replaceChildren(...GLUE.map(w => {
  const b = el('button', { type: 'button', className: 'tile' }, show(w));
  b.dataset.tap = 'glue';
  b.dataset.w = w;
  return b;
}));
deal();
// A first line to play with, so there is something to swap straight away.
for (const w of ['the', 'bells', 'linger']) if (BY[w]) P.lines[0].push(tile(w));
applyFeels();
renderFeels();
render();
