import json
import shutil
import subprocess
from pathlib import Path
from types import SimpleNamespace

import pytest
from conftest import SRT

from shizen_media.cli import main
from shizen_media.clip import ClipError, make_clip, parse_time
from shizen_media.paths import PathError
from shizen_media.tokens import tokenize_text
from shizen_media.transcribe import transcribe_file


def run(ws, *args):
    return main(["--root", str(ws.root), *args])


def test_scan_matches_subtitles(ws, capsys):
    d = ws.media / "anime" / "show"
    (d / "ep01.mkv").write_bytes(b"\0" * 10)
    (d / "ep01.ja.srt").write_bytes(SRT.encode("utf-8"))
    (d / "ep010.srt").write_bytes(SRT.encode("utf-8"))  # must not match ep01
    assert run(ws, "scan", "--json") == 0
    out = json.loads(capsys.readouterr().out)
    assert out["media"][0]["path"] == "media/anime/show/ep01.mkv"
    assert out["media"][0]["subtitles"] == ["media/anime/show/ep01.ja.srt"]
    assert out["orphan_subtitles"] == ["media/anime/show/ep010.srt"]


def test_scan_empty(ws, capsys):
    assert run(ws, "scan") == 0
    assert "No media found" in capsys.readouterr().out


def test_tokenize_without_sudachi_writes_bundle(ws):
    src = ws.media / "anime" / "show" / "ep01.ja.srt"
    src.write_bytes(SRT.encode("utf-8"))
    assert run(ws, "tokenize", str(src), "--no-sudachi") == 0
    bundle = json.loads((ws.bundles / "anime" / "show" / "ep01.ja.shizen.json").read_text(encoding="utf-8"))
    assert bundle["kind"] == "shizen-media-bundle" and bundle["version"] == 1
    assert bundle["source"] == {"file": "ep01.ja.srt", "format": "srt"}
    assert bundle["machine_transcript"] is False
    assert bundle["segments"][0] == {"idx": 0, "start_ms": 1000, "end_ms": 3500, "text": "おはよう！", "speaker": "太郎", "tokens": None}


def test_refuses_paths_outside_media(ws, tmp_path, capsys):
    outside = tmp_path / "secret.srt"
    outside.write_bytes(SRT.encode("utf-8"))
    assert run(ws, "tokenize", str(outside), "--no-sudachi") == 2
    assert "outside media/" in capsys.readouterr().err
    with pytest.raises(PathError):
        ws.output_dir(tmp_path / "elsewhere")


class FakeMorpheme:
    def __init__(self, surface, reading, lemma, pos):
        self._s, self._r, self._l, self._p = surface, reading, lemma, pos

    def surface(self):
        return self._s

    def reading_form(self):
        return self._r

    def dictionary_form(self):
        return self._l

    def part_of_speech(self):
        return [self._p, "*"]


FAKE_DICT = {
    "食べた": [FakeMorpheme("食べ", "タベ", "食べる", "動詞"), FakeMorpheme("た", "タ", "た", "助動詞")],
    "食べる": [FakeMorpheme("食べる", "タベル", "食べる", "動詞")],
    "うん": [FakeMorpheme("うん", "ウン", "うん", "感動詞")],
}


def test_tokenize_text_keeps_newlines_and_lemmas():
    toks = tokenize_text("食べた\nうん", lambda t: FAKE_DICT.get(t, []))
    assert "".join(t["surface"] for t in toks) == "食べた\nうん"
    assert toks[0] == {"surface": "食べ", "reading": "たべ", "lemma": "食べる", "pos": "動詞", "lemma_reading": "たべる"}


def test_tokenize_with_real_sudachi(ws):
    pytest.importorskip("sudachipy")
    pytest.importorskip("sudachidict_core")
    src = ws.media / "anime" / "show" / "ep01.ja.srt"
    src.write_bytes(SRT.encode("utf-8"))
    assert run(ws, "tokenize", str(src)) == 0
    bundle = json.loads((ws.bundles / "anime" / "show" / "ep01.ja.shizen.json").read_text(encoding="utf-8"))
    seg = bundle["segments"][1]
    assert "".join(t["surface"] for t in seg["tokens"]) == seg["text"]
    assert any(t.get("lemma") == "食べる" for t in seg["tokens"])
    assert bundle["tokenizer"].startswith("sudachipy")


def test_transcribe_with_fake_model(ws):
    media = ws.media / "anime" / "show" / "ep02.mp4"
    media.write_bytes(b"\0")
    fake_segments = [SimpleNamespace(start=0.5, end=2.25, text=" こんにちは ", avg_logprob=-0.2, no_speech_prob=0.01),
                     SimpleNamespace(start=3.0, end=4.0, text="  ", avg_logprob=-1, no_speech_prob=0.9)]

    class FakeModel:
        def transcribe(self, path, **kw):
            assert kw["language"] == "ja"
            return iter(fake_segments), SimpleNamespace(language="ja", duration=4.0)

    srt, js = transcribe_file(ws, media, model_size="tiny", model_factory=lambda *a: FakeModel())
    assert srt.name == "ep02.tiny.srt"
    assert "00:00:00,500 --> 00:00:02,250\nこんにちは" in srt.read_text(encoding="utf-8")
    data = json.loads(js.read_text(encoding="utf-8"))
    assert data["machine_transcript"] is True and len(data["segments"]) == 1
    # The transcript JSON can be turned into a bundle flagged as a machine transcript.
    assert run(ws, "tokenize", str(js), "--no-sudachi") == 0
    bundle = json.loads((ws.bundles / "anime" / "show" / "ep02.tiny.shizen.json").read_text(encoding="utf-8"))
    assert bundle["source"] == {"file": "ep02.mp4", "format": "whisper"} and bundle["machine_transcript"] is True


def test_parse_time():
    assert parse_time("12.5") == 12.5
    assert parse_time("00:01:02,500") == 62.5
    with pytest.raises(ClipError):
        parse_time("soon")


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="FFmpeg not on PATH")
def test_clip_with_generated_test_video(ws):
    media = ws.media / "test.mp4"
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=64x48:rate=10:duration=4",
         "-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p",
         "-c:a", "aac", str(media)],
        check=True,
    )
    out, cached = make_clip(ws, media, 1.0, 3.0)
    assert not cached and out.parent == ws.clips and out.stat().st_size > 0
    assert make_clip(ws, media, 1.0, 3.0) == (out, True)
    audio, _ = make_clip(ws, media, 1.0, 3.0, audio_only=True)
    assert audio.suffix == ".m4a"
    if shutil.which("ffprobe"):
        dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)],
                             capture_output=True, text=True, check=True).stdout
        assert abs(float(dur) - 2.0) < 0.3
    with pytest.raises(ClipError):
        make_clip(ws, media, 0, 60)
    assert not list(Path(ws.clips).glob("*.part.*"))


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs FFmpeg")
def test_proxy_makes_browser_friendly_copy_with_same_timeline(ws):
    from shizen_media.clip import make_proxy

    media = ws.media / "hevc.mkv"
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=3",
         "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-shortest", "-c:v", "libx265", "-c:a", "flac", str(media)],
        check=True,
    )
    out, cached = make_proxy(ws, media, height=120)
    assert not cached and out.parent == ws.proxies and out.suffix == ".mp4"
    assert make_proxy(ws, media, height=120) == (out, True)
    if shutil.which("ffprobe"):
        probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,height", "-of", "csv=p=0", str(out)],
                               capture_output=True, text=True, check=True).stdout
        assert "h264" in probe and "aac" in probe and "120" in probe
        dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)],
                             capture_output=True, text=True, check=True).stdout
        assert abs(float(dur) - 3.0) < 0.3


def test_same_episode_name_in_two_shows_does_not_collide(ws):
    for show in ("show", "other"):
        d = ws.media / "anime" / show
        d.mkdir(parents=True, exist_ok=True)
        (d / "ep01.ja.srt").write_bytes(SRT.replace("おはよう", show).encode("utf-8"))
        assert run(ws, "tokenize", str(d / "ep01.ja.srt"), "--no-sudachi") == 0
    a = json.loads((ws.bundles / "anime" / "show" / "ep01.ja.shizen.json").read_text(encoding="utf-8"))
    b = json.loads((ws.bundles / "anime" / "other" / "ep01.ja.shizen.json").read_text(encoding="utf-8"))
    assert a["segments"][0]["text"].startswith("show") and b["segments"][0]["text"].startswith("other")


def test_process_prefers_japanese_subtitles_and_skips_english(ws, capsys):
    d = ws.media / "anime" / "show"
    (d / "ep01.mkv").write_bytes(b"\0" * 10)
    (d / "ep01.en.srt").write_bytes(b"1\n00:00:01,000 --> 00:00:02,000\nGood morning!\n")
    (d / "ep01.srt").write_bytes(SRT.encode("utf-8"))  # untagged but Japanese
    assert run(ws, "process", "media/anime/show", "--no-proxy", "--no-sudachi", "--no-sync", "--no-audio-pack") == 0
    out = capsys.readouterr().out
    assert "Japanese subtitles (ep01.srt)" in out
    bundle = json.loads((ws.bundles / "anime" / "show" / "ep01.shizen.json").read_text(encoding="utf-8"))
    assert bundle["segments"][0]["text"] == "おはよう！"
    assert "Ready to import" in out
    # The scan lists the bundle against the episode.
    assert run(ws, "scan", "--json") == 0
    entry = json.loads(capsys.readouterr().out)["media"][0]
    assert entry["bundles"] == ["generated/bundles/anime/show/ep01.shizen.json"]


def test_process_dry_run_without_subtitles_says_it_would_transcribe(ws, capsys):
    (ws.media / "anime" / "show" / "ep03.mp4").write_bytes(b"\0")
    assert run(ws, "process", "--dry-run") == 0
    assert "would transcribe with large-v3-turbo" in capsys.readouterr().out
    assert not ws.bundles.exists()


def test_choose_japanese_audio_track():
    from shizen_media.audio import AudioTrack, choose_japanese

    dub_first = [AudioTrack(0, "eng", "eng_audio_6ch"), AudioTrack(1, "jpn", "jpn_audio_2ch")]
    assert choose_japanese(dub_first)[0] == 1
    assert choose_japanese([AudioTrack(0, None, None)])[0] == 0
    assert choose_japanese([AudioTrack(0, "und", None), AudioTrack(1, None, "Japanese 2.0")])[0] == 1
    with pytest.raises(ClipError, match="No Japanese audio"):
        choose_japanese([AudioTrack(0, "eng", None)])


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="FFmpeg not on PATH")
def test_dual_audio_file_uses_the_japanese_track(ws):
    from shizen_media.audio import audio_tracks, choose_japanese, extract_audio

    media = ws.media / "dual.mkv"
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=1",
         "-f", "lavfi", "-i", "sine=frequency=900:duration=1", "-map", "0", "-map", "1", "-c:a", "aac",
         "-metadata:s:a:0", "language=eng", "-metadata:s:a:1", "language=jpn", str(media)],
        check=True,
    )
    idx, _ = choose_japanese(audio_tracks(media))
    assert idx == 1
    wav = extract_audio(ws, media, idx)
    assert wav.suffix == ".wav" and wav.stat().st_size > 10000 and wav.parent == ws.audio
