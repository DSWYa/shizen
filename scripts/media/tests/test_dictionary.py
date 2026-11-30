import json

from shizen_media.dictionary import add_glosses, build_index, Dictionary


def entry(i, kanji, kana, senses, common=True, uk=False):
    return {
        "id": str(i),
        "kanji": [{"common": common, "text": k, "tags": []} for k in kanji],
        "kana": [{"common": common, "text": r, "tags": [], "appliesToKanji": ["*"]} for r in kana],
        "sense": [
            {"partOfSpeech": p, "appliesToKanji": ["*"], "appliesToKana": ["*"], "misc": ["uk"] if uk else [], "gloss": [{"lang": "eng", "text": g} for g in gs]}
            for p, gs in senses
        ],
    }


def test_lookup_matches_reading_and_part_of_speech(tmp_path):
    words = [
        entry(1, ["人"], ["ひと"], [(["n"], ["person"])]),
        entry(2, ["人"], ["にん"], [(["suf"], ["counter for people"])]),
        entry(3, ["鎮魂"], ["ちんこん"], [(["n"], ["repose of a soul"])]),
        entry(4, ["分かる"], ["わかる"], [(["v5r"], ["to understand"])], uk=True),
    ]
    src = tmp_path / "jmdict-eng-test.json"
    src.write_text(json.dumps({"version": "t", "dictDate": "2026-01-01", "words": words}), encoding="utf-8")
    d = Dictionary(build_index(src, tmp_path / "idx.sqlite"))

    assert d.lookup("人", "ひと", "名詞").meanings == ["person"]
    assert d.lookup("人", "にん", "名詞").meanings == ["counter for people"]
    assert d.lookup("鎮魂", None, "名詞").as_json() == {"id": "3", "w": "鎮魂", "r": "ちんこん", "m": ["repose of a soul"]}
    assert d.lookup("わかる", "わかる", "動詞").meanings == ["to understand"]  # kana spelling of a usually-kana word
    assert d.lookup("を", "を", "助詞") is None
    assert d.attribution["license"] == "CC BY-SA 4.0"

    segs = [{"tokens": [{"surface": "人", "reading": "ひと", "lemma": "人", "pos": "名詞"}, {"surface": "が", "lemma": "が", "pos": "助詞"}]}]
    assert add_glosses(segs, d) == 1 and segs[0]["tokens"][0]["gloss"]["m"] == ["person"]
