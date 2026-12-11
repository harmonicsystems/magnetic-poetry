# Magnetic Poetry

A phone-first PWA for building poems out of word tiles, inside a form (haiku, limerick, ...)
or on a free board. "Magnetic Poetry" is a working name. Deploys to GitHub Pages from
https://github.com/harmonicsystems/magnetic-poetry (remote uses the `github-harmonicsystems`
SSH alias).

Status: spec only, nothing built yet (2026-12-11). David's original notes are kept at the
bottom; when this spec and those notes disagree, ask.

## The idea

Writing on a molecular level: **every word on the board is a hinge that can swing to a
related word.** The magnets are the familiar part; the swap is what this app is for.

## The five parts

### 1. Tiles: a kit, plus your own words
- A poem starts from a **kit**: about 150 tiles drawn from the bundled vocabulary, chosen by
  tier and topic (see part 3). A kit includes the small glue words (the, of, and, -s, -ing).
- The writer can always **type a word in** to make a tile. Typed words are never blocked or
  filtered: the writer chose them.
- A kit is reproducible from `tier + topics + seed`, so a link or a printout never has to
  carry 150 words.

### 2. Tap a tile, see its neighbors
One gesture everywhere. The neighbors come in three families:

| By sound | By meaning | By origin |
|---|---|---|
| rhyme, near rhyme | synonym, antonym | shared root |
| alliteration, same stress pattern | broader / narrower word | |

- Picking a neighbor swaps the tile in place; the form's counts update live.
- Neighbors respect the current vocabulary tier (a kids' kit never suggests an out-of-tier
  word), with a plain "show more words" way out.
- Shared roots come from a small curated list of Latin, Greek and Germanic roots, each with a
  source. The app says it is a curated list, not a full etymology.

### 3. Vocabulary in tiers and topics
- **Tiers by age range**, each one containing the tiers below it. Proposed, not settled:
  early reader (about 5-7), growing reader (8-12), open (teen and adult).
- **Topics** cut across tiers: nature, weather, feelings, food, music, animals, home, night,
  and so on. A kit mixes one or more topics with the glue words.
- Every word carries: syllables, stress, pronunciation (for rhyme and alliteration), part of
  speech, tier, topics.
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
- **Madlibs / lyric mode is the same engine turned inside out**: a template is a poem where
  some tiles are slots tagged by type (noun, 2 syllables, rhymes with line 1). Locking tiles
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
- Tier boundaries and the topic list (proposed above, not confirmed by David).
- Where the kids' word lists come from, and who reviews them.
- Whether a kit can be re-dealt mid-poem without losing placed tiles (leaning: yes, placed
  tiles stay).

---

## David's original notes (2026-12-11, written in vim as a writing exercise)

I want to create a magnetic poetry app that allows the user to build their own variety of poems such as haikus and other formal writing restrictions. This should be a PWA that allows for a robust selection of vocabulary. I want to think about writing on a molecular level with scaffolding to help. For example, if a user entered a word, there should be a way to easily switch between rhymes, antonyms, synonyms, and other ways to create meaning through alliteration, contrast, different linguistic roots, and other options! FYI I wrote this .md file in vim on the terminal as an exercise to see how I could improve my own writing. I'm sure there are many similar projects out there like magnetic poetry, but I'm curious to see how you interpret this idea. We should deploy on github pages: https://github.com/harmonicsystems/magnetic-poetry

I want to have the same types of "home screen" shortcuts as BackTrack where a user can quickly create a poem given a constraint. There should be a way to save poems, copy, export, and all the basics of sharing what was created.

This could be a way for me to write lyrics or poems in a more "Madlibs" style.

It would be great if we could also generate printouts of poetry prompts so a user could print and cut and rearrange the words physically if they want to.
