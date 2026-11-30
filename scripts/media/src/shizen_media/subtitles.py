"""Minimal SRT / VTT / ASS / TXT reader for the tokenize command.

Mirrors engine/src/media (the TypeScript parsers are the reference). The web
app re-links any segment whose tokens don't reproduce its text, so small
differences in cleaning are harmless.
"""

from __future__ import annotations

import html
import re
from pathlib import Path

TIMING = re.compile(r"^\s*(\S+)\s*-->\s*(\S+)")
TS = re.compile(r"^\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?\s*$")
KANJI = r"\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF々〆ヶ"
KANA = r"ぁ-ゖァ-ヺー"
SFX_WORDS = re.compile(r"^(笑|笑い|拍手|歓声|ため息|息|泣|咳|足音|物音|音|ドア|チャイム|電話|悲鳴|BGM|音楽|SE)")


def parse_timestamp(value: str) -> int | None:
    m = TS.match(value)
    if not m:
        return None
    h = int(m.group(1) or 0)
    mi, s = int(m.group(2)), int(m.group(3))
    if mi > 59 or s > 59:
        return None
    frac = (m.group(4) or "0").ljust(3, "0")
    return ((h * 60 + mi) * 60 + s) * 1000 + int(frac)


def _strip_markup(text: str) -> str:
    text = re.sub(r"<rt[^>]*>.*?</rt>|<rp[^>]*>.*?</rp>", "", text, flags=re.S | re.I)
    text = re.sub(r"<[^>\n]*>", "", text)
    text = re.sub(r"\{\\[^}]*\}", "", text)
    return html.unescape(text)


def _strip_ruby(text: str) -> str:
    text = re.sub(r"[｜|]([^｜|《》\n]+)《[^》]*》", r"\1", text)
    text = re.sub(rf"([{KANJI}]+)《[^》]*》", r"\1", text)
    return re.sub(rf"([{KANJI}]+)[（(]([{KANA}]+)[）)]", r"\1", text)


# A bracketed group with no kana, kanji or latin letters is a kaomoji, e.g. (*≧▽≦) or （ ^ω^）,
# plus the "arms" fan subs put around it: o(…)ツ, ヽ(…)ノ, (…)/
KAOMOJI = re.compile(r"[～~]?[oOヽ٩]?[（(][^ぁ-ゖァ-ヺ一-鿿A-Za-z\n]{1,14}[）)][～~]?[ツノﾉ/oOو۶]?")
# Arms that are latin letters next to face characters, e.g. （～o￣▽￣)～o
KAOMOJI_ARMS = re.compile(r"[（(][～~]?[oO]?[￣▽≧≦^ω・´｀＾*＊\s]{2,12}[）)][～~]?[oO]?")
# Fansub group credits and URLs ("本字幕由諸神字幕組出品…", "翻译：…"), never dialogue.
CREDIT = re.compile(r"字幕[組组]|https?://|www\.|翻[译譯]\s*[:：]|后期\s*[:：]|後期\s*[:：]|校[对對]\s*[:：]")
_SOUND_END = ("音", "声", "息", "息遣い", "いびき", "アナウンス", "音楽", "BGM", "SE")


def _is_sound(label: str) -> bool:
    return bool(SFX_WORDS.match(label)) or label.endswith(_SOUND_END)


def clean_cue(raw: str, speaker: str | None = None) -> tuple[str, str | None]:
    """Clean one cue. Closed-caption labels never stay in the text: （桜備） on its own line names
    the speaker of the lines after it, and a lone （爆発音） is a sound cue, so the cue can come
    out empty (the caller then drops it)."""
    raw_lines = []
    for line in raw.split("\n"):
        line = _strip_ruby(line.replace("\u3000", " ").strip()).strip()
        line = re.sub(r"^[-－―‐]\s*", "", line)
        line = KAOMOJI_ARMS.sub("", KAOMOJI.sub("", line)).strip()
        if line:
            raw_lines.append(line)
    lines = []
    for line in raw_lines:
        whole = re.fullmatch(r"[（(]([^（）()]{1,20})[）)]", line)
        if whole:
            label = whole.group(1).strip()
            if not _is_sound(label) and len(raw_lines) > 1:
                speaker = speaker or label
            continue
        m = re.match(r"^[（(]([^（）()\s]{1,12})[）)]\s*(\S.*)$", line, flags=re.S)
        if m:
            if not _is_sound(m.group(1)):
                speaker = speaker or m.group(1)
            line = m.group(2).strip()
        else:
            m = re.match(r"^([^\s：:「」（）()［］\[\]]{1,10})[：:](?!/)\s*(\S.*)$", line, flags=re.S)
            if m and not m.group(1).isdigit():
                speaker = speaker or m.group(1)
                line = m.group(2).strip()
        # Inline sound cues, e.g. そうだね（笑）
        line = re.sub(r"[（(]([^（）()]{1,12})[）)]", lambda mm: "" if _is_sound(mm.group(1)) else mm.group(0), line).strip()
        if line:
            lines.append(line)
    return "\n".join(lines), speaker


def _finalize(cues: list[tuple[int | None, int | None, str, str | None]]) -> list[dict]:
    cleaned = []
    for order, (start, end, text, speaker) in enumerate(cues):
        t, spk = clean_cue(text, speaker or None)
        if t and not CREDIT.search(t):
            cleaned.append((start if start is not None else float("inf"), order, start, end, t, spk))
    cleaned.sort(key=lambda c: (c[0], c[1]))
    return [
        {"idx": i, "start_ms": s, "end_ms": e, "text": t, "speaker": spk}
        for i, (_, _, s, e, t, spk) in enumerate(cleaned)
    ]


def _prepare(text: str) -> str:
    return text.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")


def parse_srt(text: str) -> list[dict]:
    lines = _prepare(text).split("\n")
    cues, i = [], 0
    while i < len(lines):
        m = TIMING.match(lines[i])
        if not m:
            i += 1
            continue
        start, end = parse_timestamp(m.group(1)), parse_timestamp(m.group(2))
        i += 1
        body = []
        while i < len(lines) and lines[i].strip():
            nxt = lines[i + 1] if i + 1 < len(lines) else ""
            if TIMING.match(lines[i]) or (lines[i].strip().isdigit() and TIMING.match(nxt)):
                break
            body.append(lines[i])
            i += 1
        if start is not None and end is not None:
            cues.append((start, end, _strip_markup("\n".join(body)), None))
    return _finalize(cues)


def parse_vtt(text: str) -> list[dict]:
    cues = []
    for block in re.split(r"\n[ \t]*\n", _prepare(text)):
        lines = [l for l in block.split("\n")]
        while lines and not lines[0].strip():
            lines.pop(0)
        if not lines or re.match(r"^(NOTE|STYLE|REGION)(\s|$)", lines[0].strip()):
            continue
        ti = next((k for k, l in enumerate(lines) if re.match(r"^\s*\S+\s+-->\s+\S+", l)), None)
        if ti is None:
            continue
        m = TIMING.match(lines[ti])
        start, end = parse_timestamp(m.group(1)), parse_timestamp(m.group(2))
        if start is None or end is None:
            continue
        body = "\n".join(lines[ti + 1 :])
        voice = re.search(r"<v(?:\.[^\s>]*)?\s+([^>]+)>", body)
        cues.append((start, end, _strip_markup(body), voice.group(1).strip() if voice else None))
    return _finalize(cues)


def _strip_ass(text: str) -> str:
    out, drawing, last = [], False, 0
    for m in re.finditer(r"\{([^}]*)\}", text):
        if not drawing:
            out.append(text[last : m.start()])
        p = re.search(r"\\p(\d+)", m.group(1))
        if p:
            drawing = p.group(1) != "0"
        last = m.end()
    if not drawing:
        out.append(text[last:])
    return re.sub(r"\\[Nn]", "\n", "".join(out)).replace("\\h", " ")


def parse_ass(text: str, keep_style=None) -> list[dict]:
    """`keep_style(style_name) -> bool` drops other events (e.g. song karaoke and signs)."""
    fmt = ["layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text"]
    section, cues = "", []
    for line in _prepare(text).split("\n"):
        s = line.strip()
        sec = re.match(r"^\[(.+)\]$", s)
        if sec:
            section = sec.group(1).lower()
            continue
        if section != "events":
            continue
        if re.match(r"^format\s*:", s, re.I):
            fmt = [f.strip().lower() for f in s.split(":", 1)[1].split(",")]
            continue
        if not re.match(r"^dialogue\s*:", s, re.I):
            continue
        parts = s.split(":", 1)[1].lstrip().split(",", len(fmt) - 1)
        rec = dict(zip(fmt, parts))
        start, end = parse_timestamp(rec.get("start", "")), parse_timestamp(rec.get("end", ""))
        if start is None or end is None:
            continue
        if keep_style is not None and not keep_style((rec.get("style") or "").strip()):
            continue
        cues.append((start, end, _strip_ass(rec.get("text", "")), (rec.get("name") or "").strip() or None))
    return _finalize(cues)


def parse_text(text: str) -> list[dict]:
    cues = []
    for line in _prepare(text).split("\n"):
        for sentence in re.findall(r"[^。！？!?‼⁉]*(?:[。！？!?‼⁉]+[」』）)】〕\"'’”]*|$)", line):
            if sentence.strip():
                cues.append((None, None, sentence.strip(), None))
    return _finalize(cues)


def detect_format(text: str, filename: str = "") -> str:
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext in ("srt", "vtt"):
        return ext
    if ext in ("ass", "ssa"):
        return "ass"
    body = _prepare(text)
    if body.lstrip().startswith("WEBVTT"):
        return "vtt"
    if re.search(r"^\s*\[Script Info\]", body, re.M | re.I) or re.search(r"^Dialogue\s*:", body, re.M | re.I):
        return "ass"
    if re.search(r"\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->", body):
        return "srt"
    return "txt"


def parse_subtitles(text: str, filename: str = "") -> tuple[list[dict], str]:
    fmt = detect_format(text, filename)
    parser = {"srt": parse_srt, "vtt": parse_vtt, "ass": parse_ass, "txt": parse_text}[fmt]
    return parser(text), fmt


def to_srt(segments: list[dict]) -> str:
    def ts(ms: int) -> str:
        h, rem = divmod(ms, 3_600_000)
        m, rem = divmod(rem, 60_000)
        s, ms_ = divmod(rem, 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms_:03d}"

    blocks = []
    for i, seg in enumerate(segments, 1):
        blocks.append(f"{i}\n{ts(seg['start_ms'])} --> {ts(seg['end_ms'])}\n{seg['text']}\n")
    return "\n".join(blocks)
