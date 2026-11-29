"""SudachiPy tokenisation into the SHIZEN import bundle format (see bundle.py)."""

from __future__ import annotations

from functools import lru_cache
from typing import Any, Callable, Iterable, Protocol


class Morpheme(Protocol):
    def surface(self) -> str: ...
    def reading_form(self) -> str: ...
    def dictionary_form(self) -> str: ...
    def part_of_speech(self) -> Iterable[str]: ...


Tokenize = Callable[[str], Iterable[Morpheme]]

SPLIT_MODES = ("A", "B", "C")


def kata_to_hira(text: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)


class SudachiUnavailable(RuntimeError):
    pass


def sudachi_tokenizer(mode: str = "C", dict_name: str = "core") -> tuple[Tokenize, str]:
    """Create a SudachiPy tokenizer. Raises SudachiUnavailable with install help if missing."""
    try:
        from sudachipy import Dictionary, SplitMode  # type: ignore[import-not-found]
    except ImportError as exc:  # pragma: no cover - depends on the environment
        raise SudachiUnavailable(
            "SudachiPy is not installed. Run: uv sync --project scripts/media --extra tokenize"
        ) from exc
    import sudachipy  # type: ignore[import-not-found]

    split = {"A": SplitMode.A, "B": SplitMode.B, "C": SplitMode.C}[mode]
    d = Dictionary(dict=dict_name)
    # SudachiPy >= 0.7 renamed create() to tokenizer().
    tok = d.tokenizer(mode=split) if hasattr(d, "tokenizer") else d.create(mode=split)
    version = getattr(sudachipy, "__version__", "?")
    return (lambda text: tok.tokenize(text)), f"sudachipy {version} / sudachidict-{dict_name} / mode {mode}"


def tokenize_text(text: str, tokenize: Tokenize) -> list[dict[str, Any]]:
    """Tokenise one segment. Line breaks are kept as their own tokens so surfaces re-join to `text`."""

    @lru_cache(maxsize=4096)
    def lemma_reading(lemma: str) -> str | None:
        ms = list(tokenize(lemma))
        return kata_to_hira("".join(m.reading_form() for m in ms)) if ms else None

    out: list[dict[str, Any]] = []
    for i, line in enumerate(text.split("\n")):
        if i:
            out.append({"surface": "\n"})
        for m in tokenize(line):
            surface = m.surface()
            if not surface:
                continue
            pos = list(m.part_of_speech())
            lemma = m.dictionary_form()
            tok: dict[str, Any] = {
                "surface": surface,
                "reading": kata_to_hira(m.reading_form()),
                "lemma": lemma,
                "pos": pos[0] if pos else None,
            }
            if lemma != surface:
                tok["lemma_reading"] = lemma_reading(lemma)
            out.append(tok)
    return out


def tokenize_segments(segments: list[dict], tokenize: Tokenize) -> list[dict]:
    return [{**seg, "tokens": tokenize_text(seg["text"], tokenize)} for seg in segments]
