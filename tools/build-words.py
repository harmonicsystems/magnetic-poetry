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
FORMS = ROOT / "words/forms.tsv"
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


def spell(w, form, final_stress):
    """The regular spelling of a form. Irregular ones live in words/forms.tsv."""
    # "tap" -> "tapping": one vowel then one consonant, in a stressed last syllable.
    doubles = (len(w) >= 3 and w[-1] not in "aeiouwxy" and w[-2] in "aeiou"
               and w[-3] not in "aeiou" and final_stress)
    if form in ("s", "pl"):
        if re.search(r"(s|x|z|ch|sh)$", w):
            return w + "es"
        return w[:-1] + "ies" if re.search(r"[^aeiou]y$", w) else w + "s"
    if form == "ing":
        if re.search(r"[^eoy]e$", w):
            return w[:-1] + "ing"
        return w + (w[-1] if doubles else "") + "ing"
    if w.endswith("e"):
        return w + "d"
    if re.search(r"[^aeiou]y$", w):
        return w[:-1] + "ied"
    return w + (w[-1] if doubles else "") + "ed"


def suffix(phones, form):
    """The regular pronunciation of a form, for words CMUdict does not list."""
    last = re.sub(r"\d", "", phones[-1])
    if form == "ing":
        return phones + ["IH0", "NG"]
    if form in ("s", "pl"):
        if last in {"S", "Z", "SH", "ZH", "CH", "JH"}:
            return phones + ["IH0", "Z"]
        return phones + (["S"] if last in {"P", "T", "K", "F", "TH"} else ["Z"])
    if last in {"T", "D"}:
        return phones + ["IH0", "D"]
    return phones + (["T"] if last in {"P", "K", "F", "TH", "S", "SH", "CH"} else ["D"])


def read_forms():
    """{(word, form): spelling} from words/forms.tsv."""
    out = {}
    if FORMS.exists():
        for line in FORMS.read_text(encoding="utf-8").splitlines():
            if line.strip() and not line.startswith("#"):
                word, form, spelling = line.split("\t")
                out[(word, form)] = spelling
    return out


def make_forms(word, pos, phones, variant, stress, special, cmu, extra, missing, unlisted):
    """The other forms of a word: verbs get s / ing / past (/ pp), nouns get pl."""
    wanted = (["s", "ing", "past", "pp"] if "v" in pos else []) + (["pl"] if "n" in pos else [])
    forms = {}
    for form in wanted:
        given = special.get((word, form))
        if given == "-" or (form == "pp" and not given):
            continue
        sp = given or spell(word, form, stress.endswith("1"))
        # A word read in its second pronunciation ("bow", "bass") keeps it: build from the base.
        listed = extra.get(sp) or (cmu.get(sp) if variant == 1 else None)
        if listed:
            ph = listed[1]
        elif given and form in ("past", "pp"):
            missing.append(f"forms.tsv: {sp} ({form} of {word})")
            continue
        else:
            ph = suffix(phones, form)
            unlisted.append(sp)
        syl, st, rhyme = measure(ph)
        if sp != word:
            forms[form] = {"w": sp, "syl": syl, "stress": st, "rhyme": rhyme}
    return forms


def main():
    cmu = read_prons(CMU)
    extra = read_prons(EXTRA) if EXTRA.exists() else {}
    special = read_forms()
    words, missing, problems, unlisted = {}, [], [], []

    for tsv in sorted(p for p in (ROOT / "words").glob("*.tsv") if p != FORMS):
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
                "w": word, "n": n, "tier": int(tier), "pos": pos, "topics": {topic: group},
                "syl": syl, "stress": stress, "rhyme": rhyme, "ph": " ".join(phones),
            }
            if group != "glue":
                forms = make_forms(word, pos, phones, variant, stress, special, cmu, extra,
                                   missing, unlisted)
                if forms:
                    words[word]["forms"] = forms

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
    if unlisted:
        print(f"{len(unlisted)} forms are not in CMUdict, so they were spelled and pronounced"
              " by rule. Worth a read:\n  " + " ".join(sorted(set(unlisted))))
    print(f"{sum(len(r.get('forms', {})) for r in rows)} word forms")
    by_tier = {t: sum(r["tier"] == t for r in rows) for t in (1, 2, 3)}
    print(f"{len(rows)} words -> {OUT.relative_to(ROOT)}  (tier 1: {by_tier[1]},"
          f" tier 2: {by_tier[2]}, tier 3: {by_tier[3]})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
