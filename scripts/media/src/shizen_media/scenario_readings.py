"""Run from the repo root: uv run --project scripts/media --extra tokenize python -m shizen_media.scenario_readings

Readings for conversation lines (content/scenarios.json) so the app can show them kana first.

Writes content/scenario-readings.json: {"version": 1, "tokenizer": ..., "lines": {ja: [token, ...]}}
for every partner line and accepted answer that contains kanji.
"""
import json, re, sys
from pathlib import Path
from shizen_media.tokens import sudachi_tokenizer, tokenize_text

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
scen = json.loads((root / "content/scenarios.json").read_text(encoding="utf-8"))
scen = scen if isinstance(scen, list) else scen["scenarios"]
KANJI = re.compile(r"[\u3400-\u9fff\u3005]")
texts = []
for s in scen:
    for t in s["turns"]:
        for x in [t.get("ja")] + [a.get("ja") if isinstance(a, dict) else a for a in t.get("accepted", [])]:
            if x and KANJI.search(x) and x not in texts:
                texts.append(x)
tok, name = sudachi_tokenizer("C", "core")
lines = {}
for x in texts:
    ts = tokenize_text(x, tok)
    assert "".join(t["surface"] for t in ts) == x, x
    lines[x] = [{k: v for k, v in t.items() if v is not None} for t in ts]
out = {"version": 1, "tokenizer": name, "lines": lines}
(root / "content/scenario-readings.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(len(lines), "lines")
