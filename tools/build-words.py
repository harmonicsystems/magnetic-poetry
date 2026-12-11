#!/usr/bin/env python3
"""Build data/words.json from the hand-curated topic lists in words/*.tsv.

Each word gets its pronunciation from CMUdict (tools/vendor/cmudict), or from
words/pron-extra.txt, which wins when both have the word. From the pronunciation
come the syllable count, the stress pattern and the rhyme key.

Run from the repo root:  python3 tools/build-words.py
Exits 1, listing the words, if any word has no pronunciation.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CMU = ROOT / "tools/vendor/cmudict/cmudict.dict"
EXTRA = ROOT / "words/pron-extra.txt"
OUT = ROOT / "data/words.json"
POS = {"n", "v", "adj", "adv"}


def read_prons(path):
    """{word: {variant number: [phones]}} from a CMUdict-format file."""
    prons = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#")[0].strip()
        if not line:
            continue
        head, *phones = line.split()
        m = re.fullmatch(r"(.+?)(?:\((\d+)\))?", head)
        prons.setdefault(m.group(1), {})[int(m.group(2) or 1)] = phones
    return prons


def measure(phones):
    """Syllables, stress pattern and rhyme key of one pronunciation."""
    stress = "".join(p[-1] for p in phones if p[-1].isdigit())
    # The rhyme key runs from the last primary-stressed vowel to the end of the word.
    last = max((i for i, p in enumerate(phones) if p[-1] == "1"), default=0)
    rhyme = " ".join(re.sub(r"\d", "", p) for p in phones[last:])
    return len(stress), stress, rhyme


def main():
    cmu = read_prons(CMU)
    extra = read_prons(EXTRA) if EXTRA.exists() else {}
    words, missing, problems = {}, [], []

    for tsv in sorted((ROOT / "words").glob("*.tsv")):
        topic = tsv.stem
        for n, line in enumerate(tsv.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip() or line.startswith("#"):
                continue
            cols = line.split("\t")
            where = f"{tsv.name}:{n}"
            if len(cols) not in (4, 5):
                problems.append(f"{where}: expected 4 or 5 columns, found {len(cols)}")
                continue
            word, tier, pos, group = cols[:4]
            variant = int(cols[4]) if len(cols) == 5 else 1
            pos = pos.split(",")
            if tier not in "123" or not set(pos) <= POS:
                problems.append(f"{where}: bad tier or part of speech for {word}")
                continue
            if word in words and topic in words[word]["topics"]:
                problems.append(f"{where}: {word} is listed twice in {topic}")
                continue
            phones = (extra.get(word) or cmu.get(word) or {}).get(variant)
            if not phones:
                missing.append(f"{where}: {word}")
                continue
            syl, stress, rhyme = measure(phones)
            if word in words:  # the same word in a second topic
                words[word]["topics"][topic] = group
                words[word]["tier"] = min(words[word]["tier"], int(tier))
                continue
            words[word] = {
                "w": word, "tier": int(tier), "pos": pos, "topics": {topic: group},
                "syl": syl, "stress": stress, "rhyme": rhyme, "ph": " ".join(phones),
            }

    for p in problems:
        print("problem  " + p)
    for m in missing:
        print("no pronunciation  " + m)
    if problems or missing:
        print(f"\n{len(problems)} problems, {len(missing)} words without a pronunciation."
              " Add those to words/pron-extra.txt. Nothing written.")
        return 1

    rows = sorted(words.values(), key=lambda r: r["w"])
    body = ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("[\n" + body + "\n]\n", encoding="utf-8")
    by_tier = {t: sum(r["tier"] == t for r in rows) for t in (1, 2, 3)}
    print(f"{len(rows)} words -> {OUT.relative_to(ROOT)}  (tier 1: {by_tier[1]},"
          f" tier 2: {by_tier[2]}, tier 3: {by_tier[3]})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
