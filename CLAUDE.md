# Magnetic Poetry

A phone-first PWA for building poems out of word tiles, inside a form (haiku, limerick, ...)
or on a free board. "Magnetic Poetry" is a working name. Deploys to GitHub Pages from
https://github.com/harmonicsystems/magnetic-poetry (remote uses the `github-harmonicsystems`
SSH alias).

Status (2026-12-17): the spec, the word-data build, the first topic (music, 298 words) and a
first phone layout (haiku only, music words only) with undo, drag, trying words in place, pins
and a reading view. No PWA parts, no URL preset, no print yet. David's original notes are kept at the bottom; when this spec and those notes
disagree, ask.

## What exists

| Path | What it is |
|---|---|
| `words/<topic>.tsv` | Hand-curated topic lists, **the source of truth**: word, tier, part of speech, group, optional pronunciation variant. Only `music.tsv` so far |
| `words/pron-extra.txt` | Pronunciations CMUdict lacks or gets wrong for our use (CMUdict format). Wins over CMUdict |
| `tools/build-words.py` | `python3 tools/build-words.py` joins the lists to CMUdict and writes `data/words.json`. Writes nothing and exits 1 if any word lacks a pronunciation |
| `tools/vendor/cmudict/` | CMUdict and its license (BSD-style: keep the notice, credit CMU in the app). Build input only, never shipped whole |
| `words/forms.tsv` | Irregular forms (sing / sang / sung, spectrum / spectra) and forms a word must not have (`-`: no plural of "music"). Everything else is spelled by rule in the build |
| `words/glue.tsv` | The small words (the, a, and, ...). In the app they sit in their own row, in this file's order, and never run out |
| `index.html` | Markup and all the CSS. Phone: head, poem lines, buttons, tray, add-a-word. From 820 px wide: poem left, tray right |
| `js/app.js` | The whole app so far: `FORMS`, the state `S` (saved to `localStorage` `magnetic-poetry`), `deal()` (seeded, balanced across a topic's groups, placed and pinned tiles stay), `neighbors()` (the families in the tap sheet), `commit()` / `undo()` / `redo()`, `render()` / `renderSheet()`, one click handler, hold-to-drag |
| `data/words.json` | Generated, committed. Per word: `tier`, `pos`, `topics` (topic → group), `syl`, `stress`, `rhyme` (from the last primary stress to the end), `ph` |

Never edit `data/words.json` by hand: change a `.tsv` or `pron-extra.txt` and rebuild.

**Run it**: `python3 -m http.server 4180` in this folder, then http://127.0.0.1:4180 (the
page fetches `data/words.json`, so opening the file directly won't work).

How the layout behaves today:
- The active line has the green edge; tapping a tray word puts it there. Tapping a line or
  its count ("4 of 5") makes it the active line.
- Tapping a placed word opens the sheet: Rhymes, Starts alike, More <group> words, Same beat
  (each only when it has words in the current tier; each chip shows its syllable count), then
  Earlier / Later / Line up / Line down. "Back to tray" and "Done" sit in the sheet's pinned head.
- **Trying a word** (2026-12-17): the sheet covers only the tray (the right-hand panel from
  820 px), so the poem stays in view. Picking a chip tries it in the line (dashed edge, counts
  update) while the families stay those of the word the sheet opened on. "Keep <word>" makes
  the tried word the new starting point; "Back to <word>" restores the original; Done or a tap
  elsewhere keeps what is showing. Each kept swap is one undo step.
- **Undo / Redo** cover every change (placing, swaps, moves, drags, pins, new words, tier,
  clear). Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z too. History is in memory only: a reload keeps the
  poem and starts a fresh history.
- **Hold to drag** (ported from `sandbox/` with its default feel: lift after 400 ms, smooth
  settle): any placed, tray or small word can be carried to a place in any line, or back to
  the tray. Touch uses touch events on the touched node, the mouse uses pointer events; a short
  tap still does what it did. No movement under prefers-reduced-motion.
- **Pin words**: in the tray, "Pin words" makes taps pin instead of place; pinned words (a dot)
  survive New words, and the deal fills the rest.
- **Read** hides the tray, counts and tile edges and shows the poem as plain lines.
- Focus is put back on the same control after each redraw (a swap used to drop it on the body).
- **Word forms** (2026-12-11, David's request): the sheet's first family is "Change its form".
  Verbs carry s / ing / past (and pp when it differs: sung, shaken), nouns a plural; 474 forms
  in all, each with its own syllables and rhyme key, so "singing" rhymes with "ringing".
  The build takes a form's pronunciation from CMUdict when listed, else builds it by rule and
  prints those spellings for a read (85 today, all checked by eye). A word in a form offers
  its neighbors in the same form ("singing" → "humming", "swaying"). The progressive is two
  tiles: "is" from the small words, then the -ing form. Adjectives have no forms yet
  (louder, loudest). Typing a form ("melodies") is recognised as the listed word's form.
- A typed word gets a dashed edge and a guessed syllable count the writer can nudge in the
  sheet. "More <group> words" stands in for meaning until there is thesaurus data.
- Checked in Chromium at 390 px and 1469 px wide (2026-12-11), and at iPhone 13 emulation and
  1280 px (2026-12-17). **Not yet tried on a phone.**

## The idea

Writing on a molecular level: **every word on the board is a hinge that can swing to a
related word.** The magnets are the familiar part; the swap is what this app is for.

## The five parts

### 1. Tiles: a kit, plus your own words
- A poem starts from a **kit**: about 150 tiles drawn from the bundled vocabulary, chosen by
  tier and topic (see part 3). A kit includes the small glue words (the, of, and).
- A kit also holds a few **suffix tiles**: -s, -ed, -ing, -ly, -er, -est. They are for play
  and for the printed sheets. When one lands right after a word, the app offers the real
  form ("hum + ing: humming?") and never forces it: the writer may want "shimmerish".
- The writer can always **type a word in** to make a tile. Typed words are never blocked or
  filtered: the writer chose them.
- A kit is reproducible from `tier + topics + seed`, so a link or a printout never has to
  carry 150 words.

### 2. Tap a tile, see its neighbors
One gesture everywhere. The neighbors come in four families:

| By form | By sound | By meaning | By origin |
|---|---|---|---|
| plural, -s, -ing, past | rhyme, near rhyme | synonym, antonym | shared root |
| past participle (sung) | alliteration, same stress pattern | broader / narrower word | |

- Picking a neighbor swaps the tile in place; the form's counts update live.
- **Form comes first** because it is the swap a writer needs most: "sing" becomes "sang"
  without leaving the line. Magnetry (iOS) works this way; suffix-tile apps can't spell
  sang, leaves or humming.
- "a" and "an" are each other's neighbors, so "a aria" is one tap from "an aria". No
  warning is shown.
- Neighbors respect the current vocabulary tier (a kids' kit never suggests an out-of-tier
  word), with a plain "show more words" way out.
- Shared roots come from a small curated list of Latin, Greek and Germanic roots, each with a
  source. The app says it is a curated list, not a full etymology.

### 3. Vocabulary in tiers and topics
- **Tiers by age range**, each one containing the tiers below it (David confirmed
  2026-12-11): 1 early reader (about 5-7), 2 growing reader (8-12), 3 open (teen and adult).
- **Topics** cut across tiers (confirmed the same day): nature, weather, feelings, food,
  music, animals, home, night. A kit mixes one or more topics with the glue words.
- **Music is the deep topic.** David knows acoustics best and asked for it to be both
  technical and lyrical, so it carries real vocabulary (formant, antinode, temperament,
  comma, sympathetic) beside the lyrical (shimmer, linger, plangent, susurrus). Its groups:
  everyday, acoustics, tuning, voice, rhythm, song, instrument, motion, colour. Other topics
  can be much smaller. Musical terms keep the pronunciation musicians use ("TAM-ber").
- Within a topic, **groups** let a kit be balanced (some things, some verbs, some qualities)
  rather than dealt blind. A kit also aims for a mix of word types. The starting guess is
  about 4 nouns to 3 verbs to 2 adjectives, plus glue; tune it by writing with real kits.
- Every word carries: syllables, stress, pronunciation (for rhyme and alliteration), part of
  speech, tier, topics, and its **forms** (plural; -s, -ing, past, past participle), each
  form with its own syllables, stress and rhyme. Irregular forms live in `words/forms.tsv`.
- All word data ships with the app: offline, private, no lookups sent anywhere.
- Candidate sources: a pronouncing dictionary (CMUdict) for syllables, stress and rhyme; a
  thesaurus (WordNet) for synonyms and antonyms; published age-of-acquisition or graded word
  lists for tiers. **Check each license before bundling**, and credit every source in the app.
- The kids' tiers need a human pass, not just a frequency cut: common words are not always
  kid-appropriate words.

### 4. Forms describe, never scold
- First forms: haiku, tanka, limerick, couplet, free board.
- A form is a frame: lines with a target (syllables, and for some forms a rhyme scheme).
  A haiku shows 5 · 7 · 5 filling up. A line that runs to 8 reads "8", with no red and no
  error. Syllable counts are arguable ("fire", "poem"), so the count is information only.
- **A word with two honest counts keeps both.** CMUdict gives "fire" 1 or 2 and "every" 2 or
  3; the word keeps both, and its line shows a range ("6-7 of 7"). `pron-extra.txt` adds
  the counts CMUdict lacks ("evening" with 3). Haiku poets back this: the Haiku Society of
  America calls strict 5-7-5 a misreading of Japanese sound units. Not built yet.
- **Madlibs / lyric mode is the same engine turned inside out**: a template is a poem where
  some tiles are slots, tagged the way Mad Libs labels its blanks: a part of speech, a form
  and an optional group ("verb, -ing form", "a word from voice"), plus sound targets
  ("2 syllables", "rhymes with line 1"). For tier 1 the label is plain words ("a doing
  word", "a sound word"). Locking tiles
  and shuffling the rest is the lyric-writing move. Second version, but design the data so
  a tile can be a slot from the start.

### 5. Keeping, sharing, printing
- **The URL is the whole poem** (the BackTrack lesson): form, tier, topics, kit seed and the
  placed tiles all live in the link. With no link, the last poem is restored from storage.
- **Home-screen shortcuts** like BackTrack's: "New haiku", "New limerick", each with its own
  name and icon, each opening straight into that form. Read `~/Code/backtrack/CLAUDE.md`
  ("Home-screen presets") before building this: iOS must get **no manifest**, or every
  shortcut launches from the bare `start_url` and loses its preset.
- **Each shortcut is its own notebook.** iOS gives every home-screen shortcut separate
  storage, so the Haiku shortcut keeps haiku and the Limerick shortcut keeps limericks. That
  is accepted, not worked around.
- **Export / import moves poems between notebooks**: export a notebook (or one poem) as a
  file through the share sheet; import in another notebook. Import **merges** and never
  replaces or deletes what is already there.
- Per poem: copy as text, share link, save as image (second version).
- **Print**: the same data through a print stylesheet. Two sheets: the kit as tiles with cut
  lines, and the blank form frame to arrange them on. No server, no PDF library.

## Layout
- **Phone first.** No free-floating fridge on a phone: the poem is lines you tap words into,
  with the kit in a tray below. Tiles can be reordered within and between lines.
- Responsive up: a tablet or laptop has room for the looser, draggable board beside the tray.
- Touch targets sized for a child's finger; nothing depends on hover.

## Ground rules
- Low-stimulation: muted colours, generous whitespace, nothing auto-playing or flashing.
- Judgment-free: labels describe. No scores, no streaks, no "wrong".
- No accounts, no server, no analytics beyond Plausible if any.
- No build step unless a real need appears; word data may need a one-time script in `tools/`
  that produces a committed file.

## Build order
1. Word data: script, tiers, topics, the neighbor lookups. Everything else depends on it.
2. Phone layout: lines + tray, tap-to-swap, typed tiles, haiku frame.
3. The other forms, the URL preset, local notebook, copy and share.
4. Home-screen shortcuts with names and icons; export / import.
5. Print sheets.
6. Later: Madlibs templates, roots, image export.

## Open questions
- The tier given to each music word is Claude's first pass and waits for David's review.
- Rhymes are only found inside the loaded lists so far (music: 35 rhyme groups, 209 words
  with no rhyme partner). Tap-to-swap needs a wider general vocabulary behind the topics.
- Synonyms, antonyms and roots have no data yet. WordNet's license allows bundling for any
  purpose if its copyright notice and disclaimer ship with the app and Princeton's name
  stays out of promotion (checked 2026-12-12 via SPDX).
- The Kuperman et al. (2012) age-of-acquisition ratings for 30,000 words could check the
  tiers. Their license is not checked yet.
- The research behind the form swap, suffix tiles, slot labels and syllable ranges:
  https://claude.ai/artifact/46LF6dXkvhFCypyxEvmyKe
- Where the kids' word lists for the other topics come from, and who reviews them.
- Whether a kit can be re-dealt mid-poem without losing placed tiles (leaning: yes, placed
  tiles stay).

---

## David's original notes (2026-12-11, written in vim as a writing exercise)

I want to create a magnetic poetry app that allows the user to build their own variety of poems such as haikus and other formal writing restrictions. This should be a PWA that allows for a robust selection of vocabulary. I want to think about writing on a molecular level with scaffolding to help. For example, if a user entered a word, there should be a way to easily switch between rhymes, antonyms, synonyms, and other ways to create meaning through alliteration, contrast, different linguistic roots, and other options! FYI I wrote this .md file in vim on the terminal as an exercise to see how I could improve my own writing. I'm sure there are many similar projects out there like magnetic poetry, but I'm curious to see how you interpret this idea. We should deploy on github pages: https://github.com/harmonicsystems/magnetic-poetry

I want to have the same types of "home screen" shortcuts as BackTrack where a user can quickly create a poem given a constraint. There should be a way to save poems, copy, export, and all the basics of sharing what was created.

This could be a way for me to write lyrics or poems in a more "Madlibs" style.

It would be great if we could also generate printouts of poetry prompts so a user could print and cut and rearrange the words physically if they want to.
