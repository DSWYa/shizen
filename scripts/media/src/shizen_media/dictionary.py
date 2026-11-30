"""Dictionary meanings for media words, from JMdict.

JMdict is the Electronic Dictionary Research and Development Group's
Japanese-English dictionary (https://www.edrdg.org/jmdict/j_jmdict.html),
used here in the JSON form published by the jmdict-simplified project.
Licence: CC BY-SA 4.0. The app must credit EDRDG wherever these meanings show,
and the meanings stay in the learner's own generated bundles: SHIZEN never
commits or redistributes the dictionary.

The JSON (~120 MB) is indexed once into SQLite next to it; lookups then take
microseconds. Each content-word token gets a short gloss:
{"id", "w" (headword), "r" (reading), "m" (up to 3 meanings)}.
"""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from .paths import Workspace

INDEX_VERSION = 1
MAX_SENSES = 3
MAX_GLOSSES_PER_SENSE = 3

# Sudachi coarse POS -> JMdict partOfSpeech tag prefixes that are compatible.
POS_MATCH = {
    "名詞": ("n",), "代名詞": ("pn", "n"), "動詞": ("v",), "形容詞": ("adj-i", "adj-ix"),
    "形状詞": ("adj-na", "adj-no", "n"), "副詞": ("adv",), "感動詞": ("int",), "連体詞": ("adj-pn",),
    "接続詞": ("conj",),
}
SKIP_POS = {"助詞", "助動詞", "補助記号", "記号", "空白", "接頭辞", "接尾辞"}


class DictionaryUnavailable(RuntimeError):
    pass


def kata_to_hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def _has_kanji(s: str) -> bool:
    return any("一" <= c <= "鿿" or c == "々" for c in s)


def find_source(ws: Workspace) -> Path | None:
    d = ws.generated / "dictionaries" / "jmdict"
    files = sorted(d.glob("jmdict-eng-*.json")) if d.is_dir() else []
    return files[-1] if files else None


def build_index(source: Path, out: Path) -> Path:
    data = json.loads(source.read_text(encoding="utf-8"))
    tmp = out.with_suffix(".part")
    tmp.unlink(missing_ok=True)
    con = sqlite3.connect(tmp)
    con.executescript(
        """
        create table meta (key text primary key, value text);
        create table entry (id text primary key, data text not null);
        create table form (text text not null, entry text not null, kanji integer not null, common integer not null);
        """
    )
    for w in data["words"]:
        compact = {
            "k": [{"t": k["text"], "c": k["common"]} for k in w["kanji"]],
            "r": [{"t": r["text"], "c": r["common"], "ak": r.get("appliesToKanji", ["*"])} for r in w["kana"]],
            "s": [
                {
                    "p": s["partOfSpeech"], "ak": s["appliesToKanji"], "ar": s["appliesToKana"], "misc": s["misc"],
                    "g": [g["text"] for g in s["gloss"] if g.get("lang", "eng") == "eng"],
                }
                for s in w["sense"]
            ],
        }
        con.execute("insert into entry values (?, ?)", (w["id"], json.dumps(compact, ensure_ascii=False)))
        for k in w["kanji"]:
            con.execute("insert into form values (?, ?, 1, ?)", (k["text"], w["id"], int(k["common"])))
        for r in w["kana"]:
            con.execute("insert into form values (?, ?, 0, ?)", (kata_to_hira(r["text"]), w["id"], int(r["common"])))
    con.execute("create index form_text on form (text)")
    meta = {"index_version": str(INDEX_VERSION), "dict_version": data.get("version", ""), "dict_date": data.get("dictDate", ""), "source": source.name}
    con.executemany("insert into meta values (?, ?)", list(meta.items()))
    con.commit()
    con.close()
    tmp.replace(out)
    return out


@dataclass
class Gloss:
    id: str
    headword: str
    reading: str
    meanings: list[str]

    def as_json(self) -> dict:
        return {"id": self.id, "w": self.headword, "r": self.reading, "m": self.meanings}


class Dictionary:
    def __init__(self, index: Path):
        self.con = sqlite3.connect(f"file:{index}?mode=ro", uri=True)
        self.meta = dict(self.con.execute("select key, value from meta"))
        self._cache: dict[tuple, Gloss | None] = {}

    @property
    def attribution(self) -> dict:
        return {
            "name": "JMdict",
            "publisher": "Electronic Dictionary Research and Development Group (EDRDG)",
            "url": "https://www.edrdg.org/jmdict/j_jmdict.html",
            "license": "CC BY-SA 4.0",
            "version": self.meta.get("dict_version", ""),
            "date": self.meta.get("dict_date", ""),
            "via": "jmdict-simplified",
        }

    def lookup(self, lemma: str | None, reading: str | None, pos: str | None) -> Gloss | None:
        if not lemma or (pos in SKIP_POS):
            return None
        key = (lemma, reading, pos)
        if key not in self._cache:
            self._cache[key] = self._lookup(lemma, kata_to_hira(reading) if reading else None, pos)
        return self._cache[key]

    def _lookup(self, lemma: str, reading: str | None, pos: str | None) -> Gloss | None:
        kanji = _has_kanji(lemma)
        text = lemma if kanji else kata_to_hira(lemma)
        rows = self.con.execute("select entry, common from form where text = ? and kanji = ?", (text, int(kanji))).fetchall()
        if not rows:
            return None
        best: tuple[float, Gloss] | None = None
        for entry_id, _common in rows:
            data = json.loads(self.con.execute("select data from entry where id = ?", (entry_id,)).fetchone()[0])
            g = self._score(entry_id, data, lemma, text, kanji, reading, pos)
            if g and (best is None or g[0] > best[0]):
                best = g
        return best[1] if best else None

    def _score(self, entry_id, data, lemma, text, kanji, reading, pos):
        score = 0.0
        if kanji:
            k = next((k for k in data["k"] if k["t"] == lemma), None)
            readings = [r for r in data["r"] if "*" in r["ak"] or lemma in r["ak"]]
            head_reading = next((r["t"] for r in readings if kata_to_hira(r["t"]) == reading), None) if reading else None
            if reading and head_reading is None:
                return None  # same spelling, different word (人 ひと vs にん)
            head_reading = head_reading or (readings[0]["t"] if readings else "")
            score += 2 if (k and k["c"]) else 0
            headword = lemma
        else:
            r = next((r for r in data["r"] if kata_to_hira(r["t"]) == text), None)
            if r is None:
                return None
            head_reading = r["t"]
            score += 2 if r["c"] else 0
            # Kana spelling of a kanji word counts only when the word is usually written in kana
            # or has no kanji at all; otherwise prefer real kana words.
            uk = any("uk" in s["misc"] for s in data["s"])
            if data["k"] and not uk:
                score -= 1.5
            headword = data["k"][0]["t"] if data["k"] and not uk else head_reading
        senses = [s for s in data["s"] if ("*" in s["ak"] or (kanji and lemma in s["ak"]) or not kanji) and ("*" in s["ar"] or head_reading in s["ar"])]
        if not senses:
            return None
        prefixes = POS_MATCH.get(pos or "", ())
        if prefixes and any(p.startswith(prefixes) for p in senses[0]["p"] if p):
            score += 2
        elif prefixes and any(p.startswith(prefixes) for s in senses for p in s["p"] if p):
            score += 1
            # Put the senses that fit the part of speech first.
            senses = sorted(senses, key=lambda s: not any(p.startswith(prefixes) for p in s["p"] if p))
        meanings = ["; ".join(s["g"][:MAX_GLOSSES_PER_SENSE]) for s in senses[:MAX_SENSES] if s["g"]]
        if not meanings:
            return None
        # Earlier JMdict ids are older, more established entries: a tiny tie-breaker.
        score -= int(entry_id) / 1e9
        return score, Gloss(entry_id, headword, kata_to_hira(head_reading) if head_reading else "", meanings)


def open_dictionary(ws: Workspace) -> Dictionary:
    source = find_source(ws)
    if source is None:
        raise DictionaryUnavailable(
            "JMdict not found. Put jmdict-eng-*.json (from github.com/scriptin/jmdict-simplified releases) "
            "in generated/dictionaries/jmdict/."
        )
    index = source.with_name(f"{source.stem}.v{INDEX_VERSION}.sqlite")
    if not index.exists() or index.stat().st_mtime < source.stat().st_mtime:
        print(f"Indexing {source.name} once (about a minute)…")
        build_index(source, index)
    return Dictionary(index)


def add_glosses(segments: list[dict], dictionary: Dictionary) -> int:
    """Attach `gloss` to content-word tokens in place. Returns how many tokens got one."""
    n = 0
    for seg in segments:
        for t in seg.get("tokens") or []:
            g = dictionary.lookup(t.get("lemma"), t.get("lemma_reading") or (t.get("reading") if t.get("lemma") == t.get("surface") else None), t.get("pos"))
            if g:
                t["gloss"] = g.as_json()
                n += 1
    return n
