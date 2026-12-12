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

/** Deal the tray: a balanced draw across the topic's groups. Placed tiles stay put. */
function deal() {
  const rnd = rng(S.seed);
  const placed = new Set(S.lines.flat().map(t => row(t.w)?.w ?? t.w));
  const groups = {};
  for (const r of WORDS) {
    const g = r.topics[TOPIC];
    if (g && r.tier <= S.tier && !placed.has(r.w)) (groups[g] ||= []).push(r.w);
  }
  const lists = Object.keys(groups).sort().map(g => shuffle(groups[g], rnd));
  const kit = [];
  while (kit.length < KIT && lists.some(l => l.length)) {
    for (const l of lists) if (l.length && kit.length < KIT) kit.push(l.pop());
  }
  S.tray = shuffle(kit, rnd).map(w => tile(w));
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

// ---------- drawing

const tileButton = (t, extra = {}) =>
  el('button', { type: 'button', className: 'tile' + (t.typed ? ' typed' : ''), textContent: show(t.w), ...extra });

function render() {
  const form = FORMS[S.form];
  $('form').textContent = form.name;
  $('tier').value = S.tier;

  $('poem').replaceChildren(...S.lines.map((line, l) => {
    const n = line.reduce((sum, t) => sum + t.syl, 0);
    const box = el('div', { className: 'line' + (l === S.active ? ' active' : '') });
    box.dataset.line = l;
    for (const t of line) {
      const b = tileButton(t);
      b.dataset.placed = t.id;
      box.append(b);
    }
    if (!line.length && l === S.active) box.append(el('span', { className: 'hint', textContent: 'Tap a word below' }));
    const count = el('button', { type: 'button', className: 'count', textContent: `${n} of ${form.lines[l]}` });
    count.setAttribute('aria-label', `Line ${l + 1}: ${n} of ${form.lines[l]} syllables. Write on this line.`);
    count.setAttribute('aria-pressed', l === S.active);
    box.append(count);
    return box;
  }));

  $('glue').replaceChildren(...WORDS.filter(r => r.topics.glue).sort((a, b) => a.n - b.n).map(r => {
    const b = tileButton({ w: r.w });
    b.dataset.glue = r.w;
    return b;
  }));

  $('kit').replaceChildren(...S.tray.map(t => {
    const b = tileButton(t);
    b.dataset.tray = t.id;
    return b;
  }));
  save();
}

function renderSheet() {
  const at = find(open);
  if (!at) return $('sheet').close();
  const [l, i] = at;
  const t = S.lines[l][i];
  const body = $('sheet-body');
  const act = (label, name, disabled = false) => {
    const b = el('button', { type: 'button', textContent: label, disabled });
    b.dataset.act = name;
    return b;
  };

  const forms = otherForms(t.w);
  const families = [...(forms.length ? [['Change its form', forms]] : []), ...neighbors(t.w)].map(([name, list]) => el('section', {},
    el('h3', { textContent: name }),
    el('div', { className: 'chips' }, ...list.map(r => {
      const b = tileButton({ w: r.w });
      b.dataset.swap = r.w;
      b.append(el('sub', { textContent: r.syl }));
      b.setAttribute('aria-label', `${show(r.w)}, ${r.syl} syllable${r.syl === 1 ? '' : 's'}`);
      return b;
    }))));

  body.replaceChildren(
    el('div', { className: 'sheet-head' },
      el('h2', { id: 'sheet-word', textContent: show(t.w) }),
      el('p', { textContent: `${t.syl} syllable${t.syl === 1 ? '' : 's'}` }),
      el('button', { type: 'button', id: 'done', textContent: 'Done' })),
    ...(families.length ? families : [el('p', {
      className: 'quiet',
      textContent: row(t.w) ? 'No related words at this level yet.' : 'This is your own word, so there are no related words for it yet.',
    })]),
    el('div', { className: 'acts' },
      act('Earlier', 'left', i === 0),
      act('Later', 'right', i === S.lines[l].length - 1),
      act('Line up', 'up', l === 0),
      act('Line down', 'down', l === S.lines.length - 1),
      act('Back to tray', 'remove'),
      ...(row(t.w) ? [] : [act('One syllable fewer', 'less', t.syl <= 1), act('One syllable more', 'more')])));
}

let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  const box = $('toast');
  box.replaceChildren(text);
  if (undo) box.append(el('button', { type: 'button', textContent: 'Undo', onclick: () => { undo(); box.replaceChildren(); } }));
  toastTimer = setTimeout(() => box.replaceChildren(), undo ? 7000 : 2500);
}

// ---------- doing

function place(t) {
  S.lines[S.active].push(t);
  render();
}

function sheetAct(name) {
  const [l, i] = find(open);
  const line = S.lines[l];
  const t = line[i];
  if (name === 'left') [line[i - 1], line[i]] = [line[i], line[i - 1]];
  if (name === 'right') [line[i + 1], line[i]] = [line[i], line[i + 1]];
  if (name === 'up' || name === 'down') {
    line.splice(i, 1);
    S.active = l + (name === 'up' ? -1 : 1);
    S.lines[S.active].push(t);
  }
  if (name === 'less') t.syl -= 1;
  if (name === 'more') t.syl += 1;
  if (name === 'remove') {
    line.splice(i, 1);
    if (!row(t.w)?.topics.glue) S.tray.unshift(t);
    $('sheet').close();
  }
  render();
  if ($('sheet').open) renderSheet();
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  const d = b?.dataset ?? {};
  if (d.placed) { open = +d.placed; renderSheet(); return $('sheet').showModal(); }
  if (d.tray) {
    const i = S.tray.findIndex(t => t.id === +d.tray);
    return place(S.tray.splice(i, 1)[0]);
  }
  if (d.glue) return place(tile(d.glue));
  if (d.swap) {                      // the hinge: the tile swings to a neighbor, in place
    const [l, i] = find(open);
    Object.assign(S.lines[l][i], { w: d.swap, syl: entry(d.swap).syl, typed: false });
    render();
    return renderSheet();
  }
  if (d.act) return sheetAct(d.act);
  if (b?.id === 'done' || e.target === $('sheet')) return $('sheet').close();
  const line = e.target.closest('.line');
  if (line) { S.active = +line.dataset.line; render(); }
});

$('tier').addEventListener('change', e => { S.tier = +e.target.value; deal(); render(); });

$('redeal').addEventListener('click', () => { S.seed = (S.seed + 1) >>> 0; deal(); render(); });

$('copy').addEventListener('click', async () => {
  const text = S.lines.map(line => line.map(t => show(t.w)).join(' ')).join('\n');
  if (!text.trim()) return toast('Nothing to copy yet');
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copying is not allowed here'); }
});

$('clear').addEventListener('click', () => {
  if (!S.lines.flat().length) return;
  const before = JSON.stringify(S);
  for (const line of S.lines) {
    S.tray.unshift(...line.filter(t => !row(t.w)?.topics.glue));
    line.length = 0;
  }
  S.active = 0;
  render();
  toast('Lines cleared', () => { S = JSON.parse(before); render(); });
});

$('add').addEventListener('submit', e => {
  e.preventDefault();
  const w = $('word').value.trim().replace(/[^\p{L}\p{M}'’-]/gu, '');
  if (!w) return;
  $('word').value = '';
  place(tile(row(w) ? w.toLowerCase() : w, !row(w)));
});

// ---------- start

const res = await fetch('data/words.json');
WORDS = await res.json();
// Listed words first, so a form never hides a listed word of the same spelling.
for (const r of WORDS) BY[r.w] = { w: r.w, r, key: null, syl: r.syl, stress: r.stress, rhyme: r.rhyme };
for (const r of WORDS) for (const [key, f] of Object.entries(r.forms || {})) BY[f.w] ||= { ...f, r, key };
S = restore();
if (!S) { S = fresh(); deal(); }
render();
