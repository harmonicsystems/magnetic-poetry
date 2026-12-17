// Magnetic Poetry: the phone layout. Lines you tap words into, a tray of tiles below,
// and a sheet of neighbors when you tap a placed word. See CLAUDE.md.

const FORMS = { haiku: { name: 'Haiku', lines: [5, 7, 5] } };
const TOPIC = 'music';
const KIT = 48;            // topic tiles dealt to the tray
const NEIGHBORS = 10;      // most words shown in one family
const KEY = 'magnetic-poetry';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

let WORDS = [];            // every row of data/words.json
let BY = {};               // word -> row
let S;                     // the state: see fresh()
let open = null;           // id of the tile the sheet is showing

// ---------- words

const show = w => (w === 'i' ? 'I' : w);
/** What we know about a spelling, a listed word or one of its forms: { w, r, key, syl, stress, rhyme }. */
const entry = w => BY[w.toLowerCase()];
/** The listed word behind a spelling: "singing" and "sang" both give the row for "sing". */
const row = w => entry(w)?.r;
const firstSound = r => r.ph.split(' ')[0].replace(/\d/, '');

/** A guess for words we have no pronunciation for. The writer can correct it. */
function guessSyllables(w) {
  const s = w.toLowerCase().replace(/[^a-z]/g, '');
  let n = (s.match(/[aeiouy]+/g) || []).length;
  // A final e after a consonant is usually silent ("tone", "whale") but not in "little".
  if (n > 1 && /[^aeiouy]e$/.test(s) && !/[^aeiouy]le$/.test(s)) n -= 1;
  return Math.max(1, n);
}

function rng(seed) {       // mulberry32: the same seed deals the same kit
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** The families of related words for one word, inside the current tier. */
function neighbors(word) {
  const e = entry(word);
  if (!e) return [];
  const r = e.r;
  const rows = WORDS.filter(x => x.tier <= S.tier && x !== r);
  // Neighbors come in the same form as the word: "singing" offers "humming", not "hum".
  // "drums" can be a verb or a plural, so either kind of -s on the neighbor will do.
  const keys = e.key === 's' || e.key === 'pl' ? ['s', 'pl'] : [e.key];
  const alike = x => keys.map(k => x.forms?.[k]).find(Boolean) || x;
  const group = r.topics[TOPIC];
  const families = [
    ['Rhymes', Object.values(BY).filter(c => c.r.tier <= S.tier && c.r !== r && c.rhyme === e.rhyme)],
    ['Starts alike', rows.filter(x => !x.topics.glue && firstSound(x) === firstSound(r)).map(alike)],
    [group ? `More ${group} words` : '', group ? rows.filter(x => x.topics[TOPIC] === group).map(alike) : []],
    ['Same beat', e.syl > 1 ? rows.map(alike).filter(c => c.stress === e.stress) : []],
  ];
  return families
    .map(([name, list]) => [name, shuffle(list, rng(hash(e.w + name))).slice(0, NEIGHBORS)])
    .filter(([, list]) => list.length);
}

/** The other forms of a word (sing: sings, singing, sang, sung), without the one showing. */
function otherForms(word) {
  const r = row(word);
  if (!r) return [];
  const seen = new Set([word.toLowerCase()]);
  return [r, ...Object.values(r.forms || {})].filter(f => !seen.has(f.w) && seen.add(f.w));
}

// ---------- state

function fresh() {
  return { form: 'haiku', tier: 2, seed: Date.now() >>> 0, active: 0, next: 1, lines: [[], [], []], tray: [] };
}

const tile = (w, typed = false) => ({ id: S.next++, w, typed, syl: entry(w)?.syl ?? guessSyllables(w) });
const isGlue = t => !!row(t.w)?.topics.glue;

/** Deal the tray: a balanced draw across the topic's groups. Placed and pinned tiles stay put. */
function deal() {
  const rnd = rng(S.seed);
  const pinned = S.tray.filter(t => t.pin);
  const keep = new Set([...S.lines.flat(), ...pinned].map(t => row(t.w)?.w ?? t.w));
  const groups = {};
  for (const r of WORDS) {
    const g = r.topics[TOPIC];
    if (g && r.tier <= S.tier && !keep.has(r.w)) (groups[g] ||= []).push(r.w);
  }
  const lists = Object.keys(groups).sort().map(g => shuffle(groups[g], rnd));
  const kit = [];
  const size = Math.max(0, KIT - pinned.length);
  while (kit.length < size && lists.some(l => l.length)) {
    for (const l of lists) if (l.length && kit.length < size) kit.push(l.pop());
  }
  S.tray = [...pinned, ...shuffle(kit, rnd).map(w => tile(w))];
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window: carry on */ }
}

function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && FORMS[s.form] && Array.isArray(s.lines) && s.lines.length === FORMS[s.form].lines.length) return s;
  } catch { /* nothing saved, or not ours */ }
  return null;
}

/** Where a placed tile is: [line index, position], or null. */
function find(id) {
  for (let l = 0; l < S.lines.length; l++) {
    const i = S.lines[l].findIndex(t => t.id === id);
    if (i >= 0) return [l, i];
  }
  return null;
}

// ---------- undo and redo

// Every change to the poem or the tray goes through commit(), which keeps the state before it.
// The history lives in memory only: a reload keeps the poem but starts a fresh history.
let past = [];
let future = [];
const HISTORY = 200;

function remember(before) {
  if (before === JSON.stringify(S)) return;
  past.push(before);
  if (past.length > HISTORY) past.shift();
  future = [];
}

function commit(fn) {
  const before = JSON.stringify(S);
  fn();
  remember(before);
  render();
}

function travel(from, to) {
  closeSheet();
  if (!from.length) return;
  to.push(JSON.stringify(S));
  S = JSON.parse(from.pop());
  render();
}
const undo = () => travel(past, future);
const redo = () => travel(future, past);

// ---------- drawing

let reading = false;        // the reading view: just the words
let pinning = false;        // tapping tray words pins them instead of placing them
let gap = null;             // while a tile is carried: { line, index, width } where it would land

const tileButton = (t, extra = {}) =>
  el('button', { type: 'button', className: 'tile' + (t.typed ? ' typed' : ''), textContent: show(t.w), ...extra });

/** Rebuilding the page drops focus on the floor. Put it back on the same control, if it is still there. */
function keepFocus(draw) {
  const a = document.activeElement;
  const key = a && a !== document.body ? Object.entries(a.dataset ?? {})[0] : null;
  const id = a?.id;
  const trayAt = a?.dataset?.tray ? [...$('kit').children].indexOf(a) : -1;
  draw();
  if (!a || a === document.body || document.contains(a)) return;
  let next = id ? $(id) : key ? document.querySelector(`[data-${key[0]}="${CSS.escape(key[1])}"]`) : null;
  // A tray word just went into the poem: stay in the tray, on the word that took its place.
  if (!next && trayAt >= 0) next = $('kit').children[Math.min(trayAt, $('kit').children.length - 1)];
  next?.focus({ preventScroll: true });
}

function render() { keepFocus(draw); }

function draw() {
  const form = FORMS[S.form];
  $('form').textContent = form.name;
  $('tier').value = S.tier;
  document.body.classList.toggle('reading', reading);
  document.body.classList.toggle('pinning', pinning);

  const trying = open && anchor && S.lines.flat().find(t => t.id === open)?.w !== anchor.w;
  const lines = S.lines.map((line, l) => {
    const n = line.reduce((sum, t) => sum + t.syl, 0);
    const box = el('div', { className: 'line' + (l === S.active ? ' active' : '') });
    box.dataset.line = l;
    line.forEach((t, i) => {
      if (gap?.line === l && gap.index === i) box.append(gapBox());
      const b = tileButton(t);
      b.dataset.placed = t.id;
      if (t.id === open) b.classList.add(trying ? 'trying' : 'sel');
      box.append(b);
    });
    if (gap?.line === l && gap.index >= line.length) box.append(gapBox());
    if (!line.length && l === S.active && !gap) box.append(el('span', { className: 'hint', textContent: 'Tap a word below' }));
    const count = el('button', { type: 'button', className: 'count', textContent: `${n} of ${form.lines[l]}` });
    count.dataset.count = l;
    count.setAttribute('aria-label', `Line ${l + 1}: ${n} of ${form.lines[l]} syllables. Write on this line.`);
    count.setAttribute('aria-pressed', l === S.active);
    box.append(count);
    return box;
  });
  // Until the writer has opened a word once, say what a placed word can do.
  if (!S.explored && S.lines.some(line => line.some(t => !isGlue(t)))) {
    lines.push(el('p', { className: 'tip', textContent: 'Tap a word in your poem to try related words in its place. Hold a word to drag it.' }));
  }
  $('poem').replaceChildren(...lines);

  $('glue').replaceChildren(...WORDS.filter(r => r.topics.glue).sort((a, b) => a.n - b.n).map(r => {
    const b = tileButton({ w: r.w });
    b.dataset.glue = r.w;
    return b;
  }));

  $('kit').replaceChildren(...S.tray.map(t => {
    const b = tileButton(t);
    b.dataset.tray = t.id;
    if (t.pin) b.classList.add('pinned');
    if (pinning || t.pin) b.setAttribute('aria-pressed', !!t.pin);
    if (t.pin) b.setAttribute('aria-label', `${show(t.w)}, pinned`);
    return b;
  }));

  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  $('read').textContent = reading ? 'Write' : 'Read';
  $('read').setAttribute('aria-pressed', reading);
  $('pin').textContent = pinning ? 'Done pinning' : 'Pin words';
  $('pin').setAttribute('aria-pressed', pinning);
  $('pin-hint').hidden = !pinning;
  if (!G?.lifted) save();
}

function gapBox() {
  const g = el('span', { className: 'gap' });
  g.style.width = gap.width + 'px';
  return g;
}

// ---------- the sheet: try related words in place

let anchor = null;          // the word the sheet opened on (or last kept): { w, syl, typed }
let sheetBefore = null;     // the state when that word was opened, for one undo step per kept swap

const openTile = () => { const at = find(open); return at && S.lines[at[0]][at[1]]; };

function openSheet(id) {
  if (open && open !== id) closeSheet();
  if (open !== id) {
    open = id;
    const t = openTile();
    anchor = { w: t.w, syl: t.syl, typed: t.typed };
    sheetBefore = JSON.stringify(S);
    S.explored = true;
    $('sheet').show();
  }
  render();
  renderSheet();
  $('sheet-word').focus({ preventScroll: true });
}

/** Keep whatever word is showing: a swap being tried becomes one undo step. */
function settleSheet() {
  if (!open) return;
  const t = openTile();
  if (t && anchor && t.w !== anchor.w) {
    past.push(sheetBefore);
    if (past.length > HISTORY) past.shift();
    future = [];
  }
  if (t) anchor = { w: t.w, syl: t.syl, typed: t.typed };
  sheetBefore = JSON.stringify(S);
}

function closeSheet() {
  if (!open) return;
  settleSheet();
  open = null;
  anchor = null;
  $('sheet').close();
  render();
}

function renderSheet() {
  const at = find(open);
  if (!at) return closeSheet();
  keepFocus(() => drawSheet(at));
}

function drawSheet([l, i]) {
  const t = S.lines[l][i];
  const trying = t.w !== anchor.w;
  const body = $('sheet-body');
  const act = (label, name, disabled = false) => {
    const b = el('button', { type: 'button', textContent: label, disabled });
    b.dataset.act = name;
    return b;
  };
  const plural = n => `${n} syllable${n === 1 ? '' : 's'}`;

  // The families stay those of the word the sheet opened on, so trying "solo" for "banjo"
  // leaves banjo's other neighbors in reach. Keep makes the tried word the new starting point.
  const forms = otherForms(anchor.w);
  const families = [...(forms.length ? [['Change its form', forms]] : []), ...neighbors(anchor.w)].map(([name, list]) => el('section', {},
    el('h3', { textContent: name }),
    el('div', { className: 'chips' }, ...list.map(r => {
      const b = tileButton({ w: r.w });
      b.dataset.swap = r.w;
      b.append(el('sub', { textContent: r.syl }));
      b.setAttribute('aria-label', `Try ${show(r.w)}, ${plural(r.syl)}`);
      b.setAttribute('aria-pressed', r.w === t.w);
      return b;
    }))));

  const head = el('div', { className: 'sheet-head' },
    el('div', { className: 'sheet-row' },
      el('h2', { id: 'sheet-word', tabIndex: -1, textContent: show(t.w) }),
      el('p', { textContent: plural(t.syl) }),
      act('Back to tray', 'remove'),
      el('button', { type: 'button', id: 'done', textContent: 'Done' })));
  if (trying) {
    head.append(el('div', { className: 'sheet-row trying-row' },
      act(`Keep ${show(t.w)}`, 'keep'),
      act(`Back to ${show(anchor.w)}`, 'revert')));
  }

  body.replaceChildren(
    head,
    ...(families.length ? families : [el('p', {
      className: 'quiet',
      textContent: row(anchor.w) ? 'No related words at this level yet.' : 'This is your own word, so there are no related words for it yet.',
    })]),
    el('div', { className: 'acts' },
      act('Earlier', 'left', i === 0),
      act('Later', 'right', i === S.lines[l].length - 1),
      act('Line up', 'up', l === 0),
      act('Line down', 'down', l === S.lines.length - 1),
      ...(row(t.w) ? [] : [act('One syllable fewer', 'less', t.syl <= 1), act('One syllable more', 'more')])));
}

let toastTimer;
function toast(text, undoIt) {
  clearTimeout(toastTimer);
  const box = $('toast');
  box.replaceChildren(text);
  if (undoIt) box.append(el('button', { type: 'button', textContent: 'Undo', onclick: () => { undoIt(); box.replaceChildren(); } }));
  toastTimer = setTimeout(() => box.replaceChildren(), undoIt ? 7000 : 2500);
}

// ---------- doing

function place(t) {
  commit(() => S.lines[S.active].push(t));
}

function sheetAct(name) {
  const t = openTile();
  if (name === 'keep') { settleSheet(); render(); return renderSheet(); }
  if (name === 'revert') {
    Object.assign(t, anchor);
    render();
    return renderSheet();
  }
  settleSheet();
  if (name === 'remove') {
    commit(() => {
      const [l, i] = find(open);
      S.lines[l].splice(i, 1);
      if (!isGlue(t)) S.tray.unshift(t);
    });
    return closeSheet();
  }
  commit(() => {
    const [l, i] = find(open);
    const line = S.lines[l];
    if (name === 'left') [line[i - 1], line[i]] = [line[i], line[i - 1]];
    if (name === 'right') [line[i + 1], line[i]] = [line[i], line[i + 1]];
    if (name === 'up' || name === 'down') {
      line.splice(i, 1);
      S.active = l + (name === 'up' ? -1 : 1);
      S.lines[S.active].push(t);
    }
    if (name === 'less') t.syl -= 1;
    if (name === 'more') t.syl += 1;
  });
  sheetBefore = JSON.stringify(S);
  anchor = { w: t.w, syl: t.syl, typed: t.typed };
  renderSheet();
}

document.addEventListener('click', e => {
  if (performance.now() < quietUntil) return;           // the click a browser sends after a drag
  const b = e.target.closest('button');
  const d = b?.dataset ?? {};
  // A tap outside the sheet keeps what is showing and closes it, then does what it does.
  if (open && !e.target.closest('#sheet, #toast') && !d.placed) closeSheet();
  if (d.placed) return openSheet(+d.placed);
  if (d.tray) {
    const i = S.tray.findIndex(t => t.id === +d.tray);
    if (pinning) return commit(() => { S.tray[i].pin = !S.tray[i].pin; });
    return commit(() => S.lines[S.active].push(S.tray.splice(i, 1)[0]));
  }
  if (d.glue) return place(tile(d.glue));
  if (d.swap) {                      // the hinge: try a neighbor in place, in the line
    const t = openTile();
    Object.assign(t, { w: d.swap, syl: entry(d.swap).syl, typed: false });
    render();
    return renderSheet();
  }
  if (d.act) return sheetAct(d.act);
  if (b?.id === 'done') return closeSheet();
  const line = e.target.closest('.line');
  if (line && !reading) { S.active = +line.dataset.line; render(); }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && open) { closeSheet(); return; }
  if (e.target.closest?.('input, select')) return;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); return redo(); }
});

$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);

$('tier').addEventListener('change', e => commit(() => { S.tier = +e.target.value; deal(); }));

$('redeal').addEventListener('click', () => {
  pinning = false;
  commit(() => { S.seed = (S.seed + 1) >>> 0; deal(); });
});

$('pin').addEventListener('click', () => { pinning = !pinning; render(); });

$('read').addEventListener('click', () => { closeSheet(); reading = !reading; pinning = false; render(); });

$('copy').addEventListener('click', async () => {
  const text = S.lines.map(line => line.map(t => show(t.w)).join(' ')).join('\n');
  if (!text.trim()) return toast('Nothing to copy yet');
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copying is not allowed here'); }
});

$('clear').addEventListener('click', () => {
  if (!S.lines.flat().length) return;
  commit(() => {
    for (const line of S.lines) {
      S.tray.unshift(...line.filter(t => !isGlue(t)));
      line.length = 0;
    }
    S.active = 0;
  });
  toast('Lines cleared', undo);
});

$('add').addEventListener('submit', e => {
  e.preventDefault();
  const w = $('word').value.trim().replace(/[^\p{L}\p{M}'’-]/gu, '');
  if (!w) return;
  $('word').value = '';
  place(tile(row(w) ? w.toLowerCase() : w, !row(w)));
});

// ---------- hold, carry, drop (from sandbox/, with its default feel: lift, then a smooth settle)

const HOLD = 400;           // ms before a held tile lifts
let G = null;               // the gesture under way
let quietUntil = 0;         // swallow the click a browser sends after a drag ends
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Touch drives touch and the pointer drives the mouse: pointer events alone cancel the moment
// a browser starts to scroll, and a lifted tile must stop the scroll instead. A tap that never
// lifts is left alone, so the ordinary click handler above does the work.
function start(target, x, y, pid) {
  const e = target.closest?.('[data-placed], [data-tray], [data-glue]');
  if (!e || G || reading || pinning || e.closest('#sheet')) return false;
  G = { e, x, y, pid, lifted: false, inPoem: !!e.closest('#poem') };
  e.classList.add('pressing');
  G.timer = setTimeout(lift, HOLD);
  return true;
}

function move(x, y) {
  if (!G.lifted) { if (Math.hypot(x - G.x, y - G.y) > 10) cancel(); return; }
  carry(x, y);
}

function end(x, y) {
  if (G.lifted) { quietUntil = performance.now() + 400; return drop(x, y); }
  cancel();
}

function cancel() {
  clearTimeout(G.timer);
  G.off?.();
  G.e.classList.remove('pressing');
  G = null;
}

document.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'touch' && ev.button === 0) start(ev.target, ev.clientX, ev.clientY, 'mouse'); });
document.addEventListener('pointermove', ev => { if (G?.pid === 'mouse' && ev.pointerType !== 'touch') move(ev.clientX, ev.clientY); });
document.addEventListener('pointerup', ev => { if (G?.pid === 'mouse' && ev.pointerType !== 'touch') end(ev.clientX, ev.clientY); });

const touchOf = (ev, id) => [...ev.changedTouches].find(t => t.identifier === id);
// Lifting re-renders the board, which takes the touched element out of the page. Its touch
// events keep going to that element but no longer bubble, so listen on the element itself.
function onTouchMove(ev) {
  const t = G && touchOf(ev, G.pid);
  if (!t) return;
  if ((G.lifted || G.inPoem) && ev.cancelable) ev.preventDefault();
  move(t.clientX, t.clientY);
}
function onTouchEnd(ev) {
  const t = G && touchOf(ev, G.pid);
  if (!t) return;
  if (G.lifted && ev.cancelable) ev.preventDefault();   // no click after a drop
  if (ev.type === 'touchcancel') { if (G.lifted) drop(); else cancel(); }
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
document.addEventListener('contextmenu', ev => { if (ev.target.closest('.tile')) ev.preventDefault(); });

function lift() {
  closeSheet();
  const { e } = G;
  const r = e.getBoundingClientRect();
  e.classList.remove('pressing');
  Object.assign(G, { lifted: true, lx: G.x, ly: G.y, rect: r, before: JSON.stringify(S) });

  // What is carried: a placed or tray tile, or a new copy of a small word.
  if (e.dataset.glue) G.tile = tile(e.dataset.glue);
  else {
    const id = +(e.dataset.placed || e.dataset.tray);
    const at = find(id);
    if (at) {
      G.tile = S.lines[at[0]].splice(at[1], 1)[0];
      gap = { line: at[0], index: at[1], width: r.width };   // nothing jumps until you move
    } else G.tile = S.tray.splice(S.tray.findIndex(t => t.id === id), 1)[0];
  }
  G.target = gap ? { line: gap.line, index: gap.index } : null;

  const face = e.cloneNode(true);
  face.classList.remove('pressing', 'sel', 'trying');
  face.style.width = r.width + 'px';
  G.ghost = el('div', { id: 'ghost' }, face);
  G.ghost.setAttribute('aria-hidden', 'true');
  document.body.append(G.ghost);
  placeGhost(r.left, r.top);
  render();
}

function placeGhost(x, y, ghost = G.ghost) { ghost.style.transform = `translate(${x}px, ${y}px)`; }

function carry(x, y) {
  G.lx = x; G.ly = y;
  placeGhost(G.rect.left + x - G.x, G.rect.top + y - G.y);
  const t = targetAt(x, y);
  if ((t && G.target && t.line === G.target.line && t.index === G.target.index) || (!t && !G.target)) return;
  G.target = t;
  gap = t ? { ...t, width: G.rect.width } : null;
  render();
}

/** Where a tile let go at (x, y) would land: a line and a place in it, or null for the tray. */
function targetAt(x, y) {
  const tray = $('tray').getBoundingClientRect();
  if (x >= tray.left && x <= tray.right && y >= tray.top + 10 && y <= tray.bottom) return null;
  let best = null, dist = Infinity;
  for (const l of document.querySelectorAll('.line')) {
    const r = l.getBoundingClientRect();
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < dist) { dist = d; best = l; }
  }
  if (!best) return null;
  const tiles = [...best.querySelectorAll('[data-placed]')];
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
  gap = null;
  const t = g.target;
  if (t) { S.lines[t.line].splice(t.index, 0, g.tile); S.active = t.line; }
  else if (!isGlue(g.tile)) S.tray.unshift(g.tile);        // a small word let go on the tray just goes
  remember(g.before);
  render();

  const dest = document.querySelector(`[data-placed="${g.tile.id}"], [data-tray="${g.tile.id}"]`);
  if (!dest || still.matches) return g.ghost.remove();
  const from = g.ghost.getBoundingClientRect(), to = dest.getBoundingClientRect();
  dest.classList.add('hidden');
  g.ghost.animate([{ transform: `translate(${from.left}px, ${from.top}px)` }, { transform: `translate(${to.left}px, ${to.top}px)` }],
    { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' })
    .onfinish = () => { dest.classList.remove('hidden'); g.ghost.remove(); };
  placeGhost(to.left, to.top, g.ghost);
}

// ---------- start

const res = await fetch('data/words.json');
WORDS = await res.json();
// Listed words first, so a form never hides a listed word of the same spelling.
for (const r of WORDS) BY[r.w] = { w: r.w, r, key: null, syl: r.syl, stress: r.stress, rhyme: r.rhyme };
for (const r of WORDS) for (const [key, f] of Object.entries(r.forms || {})) BY[f.w] ||= { ...f, r, key };
S = restore();
if (!S) { S = fresh(); deal(); }
render();
