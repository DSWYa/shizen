import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

from shizen_media.library import build_library, describe, episode_id
from shizen_media.server import (
    Library,
    library_json,
    load_token,
    make_handler,
    pairing_link,
    parse_range,
    sign,
    verify,
)

ORIGIN = "https://dswya.github.io"


def make_episode(ws, *, bundle=True, whisper=False, pack=True, proxy=True):
    d = ws.media / "anime" / "polar-bear-cafe" / "ep2"
    d.mkdir(parents=True, exist_ok=True)
    (d / "PBC - 02.mkv").write_bytes(b"\0" * 10)
    gen = lambda base: (ws.generated / base / "anime" / "polar-bear-cafe" / "ep2")
    if bundle:
        gen("bundles").mkdir(parents=True, exist_ok=True)
        segs = [{"idx": i, "start_ms": 1000 * (i + 1), "end_ms": 1000 * (i + 1) + 500, "text": "あ"} for i in range(10)]
        (gen("bundles") / "PBC - 02.ja.shizen.json").write_text(json.dumps({"segments": segs, "machine_transcript": False}), encoding="utf-8")
        if whisper:
            (gen("bundles") / "PBC - 02.large-v3-turbo.shizen.json").write_text(json.dumps({"segments": segs[:2], "machine_transcript": True}), encoding="utf-8")
    if proxy:
        gen("proxies").mkdir(parents=True, exist_ok=True)
        (gen("proxies") / "PBC - 02.abc.mp4").write_bytes(bytes(range(256)) * 4)
    if pack:
        gen("audio-packs").mkdir(parents=True, exist_ok=True)
        (gen("audio-packs") / "PBC - 02.def.m4a").write_bytes(b"a" * 100)


def test_describe_titles_from_folders():
    assert describe("media/anime/polar-bear-cafe/ep2/x.mkv") == ("Polar Bear Cafe", "Episode 2", "anime")
    assert describe("media/anime/fire-force/S01E01-Shinra [1].mkv") == ("Fire Force", "S1 E1", "anime")
    assert describe("media/anime/show/Show - 03 [1080p].mkv") == ("Show", "Episode 3", "anime")
    assert describe("media/television/some-drama/x.mkv")[2] == "tv"


def test_library_prefers_real_subtitles_and_finds_outputs(ws):
    make_episode(ws, whisper=True)
    [ep] = build_library(ws)
    assert ep.id == episode_id("media/anime/polar-bear-cafe/ep2/PBC - 02.mkv")
    assert ep.bundle.name == "PBC - 02.ja.shizen.json"
    assert ep.video.suffix == ".mp4" and ep.audio.suffix == ".m4a"
    assert ep.lines == 10 and ep.fingerprint == [1000 * (i + 1) for i in range(8)]
    assert not ep.machine_transcript


def test_mkv_without_proxy_has_no_video(ws):
    make_episode(ws, proxy=False)
    [ep] = build_library(ws)
    assert ep.video is None  # an .mkv often won't play in a browser


def test_signing_and_expiry():
    sig = sign("t" * 40, "abcdef0123456789", "video", 2000)
    assert verify("t" * 40, "abcdef0123456789", "video", "2000", sig, now=1000)
    assert not verify("t" * 40, "abcdef0123456789", "video", "2000", sig, now=3000)  # expired
    assert not verify("t" * 40, "abcdef0123456789", "audio", "2000", sig, now=1000)  # other file
    assert not verify("u" * 40, "abcdef0123456789", "video", "2000", sig, now=1000)  # other key


def test_parse_range():
    assert parse_range(None, 100) is None
    assert parse_range("bytes=0-", 100) == (0, 99)
    assert parse_range("bytes=10-19", 100) == (10, 19)
    assert parse_range("bytes=90-500", 100) == (90, 99)
    assert parse_range("bytes=-10", 100) == (90, 99)
    with pytest.raises(ValueError):
        parse_range("bytes=100-", 100)


def test_token_is_kept_and_rotates(ws):
    a = load_token(ws)
    assert load_token(ws) == a and len(a) >= 32
    assert load_token(ws, rotate=True) != a


def test_pairing_link_keeps_token_in_fragment():
    link = pairing_link("http://localhost:8787", "tok")
    assert link.startswith("https://dswya.github.io/shizen/#") and "?" not in link


@pytest.fixture
def server(ws):
    make_episode(ws)
    token = load_token(ws)
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(Library(ws), token, (ORIGIN,)))
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}", token
    httpd.shutdown()
    httpd.server_close()


def get(url, headers=None, method="GET"):
    req = urllib.request.Request(url, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def test_library_needs_token(server):
    base, token = server
    assert get(f"{base}/api/library")[0] == 401
    assert get(f"{base}/api/library", {"Authorization": "Bearer wrong"})[0] == 401
    status, headers, body = get(f"{base}/api/library", {"Authorization": f"Bearer {token}", "Origin": ORIGIN})
    assert status == 200 and headers["Access-Control-Allow-Origin"] == ORIGIN
    lib = json.loads(body)
    [ep] = lib["episodes"]
    assert ep["title"] == "Polar Bear Cafe" and ep["video"] and ep["audio"] and ep["bundle"]
    assert "media/" not in body.decode()  # no local paths leave the PC


def test_other_origins_get_no_cors(server):
    base, token = server
    _, headers, _ = get(f"{base}/api/library", {"Authorization": f"Bearer {token}", "Origin": "https://evil.example"})
    assert "Access-Control-Allow-Origin" not in headers


def test_preflight_allows_private_network(server):
    base, _ = server
    status, headers, _ = get(
        f"{base}/api/library",
        {"Origin": ORIGIN, "Access-Control-Request-Method": "GET", "Access-Control-Request-Private-Network": "true"},
        method="OPTIONS",
    )
    assert status == 204 and headers["Access-Control-Allow-Private-Network"] == "true"


def test_signed_files_with_ranges(server):
    base, token = server
    lib = json.loads(get(f"{base}/api/library", {"Authorization": f"Bearer {token}"})[2])
    video = lib["episodes"][0]["video"]
    status, headers, body = get(video, {"Range": "bytes=10-19"})
    assert status == 206 and body == bytes(range(10, 20)) and headers["Content-Range"] == "bytes 10-19/1024"
    status, _, body = get(video)
    assert status == 200 and len(body) == 1024
    bundle = json.loads(get(lib["episodes"][0]["bundle"])[2])
    assert len(bundle["segments"]) == 10
    tampered = video.replace("/video?", "/audio?")
    assert get(tampered)[0] == 403
    assert get(video.split("?")[0])[0] == 403
    assert get(f"{base}/files/../../etc/passwd")[0] == 404


def test_watcher_knows_what_still_needs_work(ws):
    from shizen_media.scan import scan
    from shizen_media.server import needs_work

    make_episode(ws)
    [entry], _ = scan(ws)
    assert not needs_work(entry, ws)
    make_episode(ws, pack=False)
    for p in (ws.generated / "audio-packs").rglob("*.m4a"):
        p.unlink()
    [entry], _ = scan(ws)
    assert needs_work(entry, ws)
