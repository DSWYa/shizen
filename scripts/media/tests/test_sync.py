import random

import pytest

pytest.importorskip("numpy")

from shizen_media import sync  # noqa: E402


def speech(seed=1, minutes=22):
    """Random dialogue-like speech: 0.6-4 s lines with 0.2-6 s gaps."""
    rnd = random.Random(seed)
    t, out = 5000, []
    while t < minutes * 60_000:
        d = rnd.randint(600, 4000)
        out.append((t, t + d))
        t += d + rnd.randint(200, 6000)
    return out


def test_keeps_timing_that_already_matches():
    ref = speech()
    r = sync.align(ref, ref)
    assert not r.applied and r.baseline > 0.99


@pytest.mark.parametrize("offset", [7300, -42000, 150_000])
def test_recovers_a_global_offset(offset):
    ref = speech()
    sub = [(a + offset, b + offset) for a, b in ref]
    r = sync.align(sub, ref)
    assert r.applied and abs(r.offset_ms + offset) <= 40
    fixed = sync.apply([{"start_ms": a, "end_ms": b, "text": "x"} for a, b in sub], r)
    assert abs(fixed[100]["start_ms"] - ref[100][0]) <= 60


def test_recovers_a_frame_rate_mismatch():
    ref = speech(2)
    scale = 25 / 23.976
    sub = [(int(a / scale) + 1500, int(b / scale) + 1500) for a, b in ref]
    r = sync.align(sub, ref)
    assert r.applied and r.scale == pytest.approx(scale)
    fixed = sync.apply([{"start_ms": a, "end_ms": b} for a, b in sub], r)
    assert max(abs(f["start_ms"] - a) for f, (a, _) in zip(fixed, ref)) <= 80


def test_nudges_sections_that_differ_locally():
    ref = speech(3)
    half = ref[len(ref) // 2][0]
    sub = [(a + 5000 + (3000 if a >= half else 0), b + 5000 + (3000 if a >= half else 0)) for a, b in ref]
    r = sync.align(sub, ref)
    fixed = sync.apply([{"start_ms": a, "end_ms": b} for a, b in sub], r)
    late = [abs(f["start_ms"] - a) for f, (a, _) in zip(fixed, ref) if a >= half + sync.WINDOW_S * 1000]
    assert late and sorted(late)[len(late) // 2] <= 60  # most lines in moved sections land on time


def test_lines_before_zero_do_not_wrap_around():
    a = sync._activity([(-5000, -1000), (100, 200)], 100)
    assert a.sum() == 5
