"""`shizen-media serve`: a small media server on the learner's own PC.

The SHIZEN app (GitHub Pages) asks it for the episode list, imports new
episodes on its own, and streams video and lesson audio from it, so nothing has
to be added by hand and the phone can play the same episodes. Progress still
syncs through Supabase; this server only ever hands out the learner's own media
files, and only to someone holding its token.

Security:
- Binds to 127.0.0.1 by default. Other devices reach it through Tailscale
  (`tailscale serve`, private to the learner's devices, HTTPS) rather than the
  open LAN or internet.
- /api/library needs the token (Authorization: Bearer …). It answers with file
  URLs signed with HMAC that expire, because <video src> can't send headers.
- Only files the library lists (generated/ outputs and media/ files) can be
  served; there are no path parameters.
- CORS allows only the app's own origins.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import mimetypes
import re
import secrets
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlsplit

from . import __version__
from .library import Episode, build_library
from .paths import Workspace

PROTOCOL = 1
DEFAULT_PORT = 8787
DEFAULT_ORIGINS = ("https://dswya.github.io", "http://localhost:5173", "http://127.0.0.1:5173")
APP_URL = "https://dswya.github.io/shizen/"
URL_TTL_S = 24 * 3600
CHUNK = 256 * 1024
KINDS = ("bundle", "video", "audio")


def load_token(ws: Workspace, *, rotate: bool = False) -> str:
    """The server's secret, kept in generated/server/token (gitignored)."""
    d = ws.output_dir(ws.generated / "server")
    path = d / "token"
    if path.is_file() and not rotate:
        token = path.read_text(encoding="utf-8").strip()
        if len(token) >= 32:
            return token
    token = secrets.token_urlsafe(32)
    path.write_text(token, encoding="utf-8")
    return token


def sign(token: str, episode: str, kind: str, exp: int) -> str:
    msg = f"{episode}/{kind}/{exp}".encode()
    return hmac.new(token.encode(), msg, hashlib.sha256).hexdigest()[:40]


def verify(token: str, episode: str, kind: str, exp: str, sig: str, now: float | None = None) -> bool:
    if not exp.isdigit() or int(exp) < (now if now is not None else time.time()):
        return False
    return hmac.compare_digest(sign(token, episode, kind, int(exp)), sig)


def parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    """`bytes=a-b` → inclusive (start, end) clamped to the file; None means the whole file.
    Raises ValueError for a range that can't be satisfied."""
    if not header:
        return None
    m = re.fullmatch(r"\s*bytes=(\d*)-(\d*)\s*", header)
    if not m or (m.group(1) == "" and m.group(2) == ""):
        return None  # multi-range or junk: send the whole file
    a, b = m.group(1), m.group(2)
    if a == "":  # suffix: last N bytes
        n = int(b)
        if n == 0:
            raise ValueError("empty suffix range")
        return max(0, size - n), size - 1
    start = int(a)
    end = min(int(b), size - 1) if b else size - 1
    if start >= size or start > end:
        raise ValueError("range not satisfiable")
    return start, end


def library_json(episodes: list[Episode], token: str, base: str, now: float | None = None) -> dict:
    # Rounded to the hour so links stay identical for a while (the browser can cache them).
    t = now if now is not None else time.time()
    exp = int((t // 3600) * 3600 + URL_TTL_S + 3600)

    def url(ep: Episode, kind: str, path: Path | None) -> str | None:
        if path is None:
            return None
        return f"{base}/files/{ep.id}/{kind}?exp={exp}&sig={sign(token, ep.id, kind, exp)}"

    return {
        "server": "shizen-media",
        "protocol": PROTOCOL,
        "version": __version__,
        "expires": exp * 1000,
        "episodes": [
            {
                "id": ep.id,
                "title": ep.title,
                "part_label": ep.part_label,
                "media_type": ep.media_type,
                "machine_transcript": ep.machine_transcript,
                "lines": ep.lines,
                "fingerprint": ep.fingerprint,
                "updated": int(ep.updated * 1000),
                "bundle": url(ep, "bundle", ep.bundle),
                "video": url(ep, "video", ep.video),
                "audio": url(ep, "audio", ep.audio),
            }
            for ep in episodes
        ],
    }


class Library:
    """Rebuilt at most every few seconds; the watcher marks it stale after processing."""

    def __init__(self, ws: Workspace, ttl: float = 5.0):
        self.ws, self.ttl = ws, ttl
        self._lock = threading.Lock()
        self._episodes: list[Episode] = []
        self._at = 0.0

    def episodes(self) -> list[Episode]:
        with self._lock:
            if time.monotonic() - self._at > self.ttl:
                self._episodes = build_library(self.ws)
                self._at = time.monotonic()
            return self._episodes

    def stale(self) -> None:
        with self._lock:
            self._at = 0.0

    def get(self, episode_id: str) -> Episode | None:
        return next((e for e in self.episodes() if e.id == episode_id), None)


def make_handler(library: Library, token: str, origins: tuple[str, ...]):
    class Handler(BaseHTTPRequestHandler):
        server_version = f"shizen-media/{__version__}"
        protocol_version = "HTTP/1.1"

        # --- helpers -------------------------------------------------------
        def _cors(self) -> None:
            origin = self.headers.get("Origin")
            if origin and origin in origins:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges")

        def _json(self, status: int, body: dict) -> None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)

        def _base(self) -> str:
            # Behind `tailscale serve` the Host is the tailnet name; X-Forwarded-Proto says https.
            host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or f"localhost:{self.server.server_address[1]}"
            proto = self.headers.get("X-Forwarded-Proto") or "http"
            return f"{proto}://{host}"

        def log_message(self, fmt: str, *args) -> None:  # quieter: no query strings (signatures) in the log
            line = fmt % args
            print(f"  {self.address_string()} {re.sub(r'[?][^ ]*', '', line)}", file=sys.stderr)

        # --- verbs ---------------------------------------------------------
        def do_OPTIONS(self) -> None:  # CORS preflight, incl. Chrome's Private/Local Network Access
            self.send_response(204)
            self._cors()
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Range")
            self.send_header("Access-Control-Max-Age", "600")
            if self.headers.get("Access-Control-Request-Private-Network") == "true":
                self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_HEAD(self) -> None:
            self.do_GET()

        def do_GET(self) -> None:
            try:
                self._route()
            except (ConnectionError, TimeoutError):
                pass  # the player seeked or closed; normal for video
            except Exception:  # never take the server down for one request
                traceback.print_exc()
                try:
                    self._json(500, {"error": "server error"})
                except OSError:
                    pass

        def _route(self) -> None:
            url = urlsplit(self.path)
            if url.path in ("/", "/api/health"):
                return self._json(200, {"server": "shizen-media", "protocol": PROTOCOL, "version": __version__})
            if url.path == "/api/library":
                auth = self.headers.get("Authorization", "")
                given = auth[7:] if auth.startswith("Bearer ") else ""
                if not hmac.compare_digest(given.encode(), token.encode()):
                    return self._json(401, {"error": "wrong or missing token"})
                return self._json(200, library_json(library.episodes(), token, self._base()))
            m = re.fullmatch(r"/files/([0-9a-f]{16})/(bundle|video|audio)", url.path)
            if m:
                q = parse_qs(url.query)
                ep_id, kind = m.group(1), m.group(2)
                if not verify(token, ep_id, kind, q.get("exp", [""])[0], q.get("sig", [""])[0]):
                    return self._json(403, {"error": "link expired or invalid; reload SHIZEN"})
                ep = library.get(ep_id)
                path = getattr(ep, kind) if ep else None
                if path is None or not path.is_file():
                    return self._json(404, {"error": "not on this PC any more"})
                return self._file(path, kind)
            return self._json(404, {"error": "not found"})

        def _file(self, path: Path, kind: str) -> None:
            size = path.stat().st_size
            ctype = "application/json; charset=utf-8" if kind == "bundle" else (mimetypes.guess_type(path.name)[0] or "application/octet-stream")
            if path.suffix.lower() == ".m4a":
                ctype = "audio/mp4"
            try:
                rng = parse_range(self.headers.get("Range"), size)
            except ValueError:
                self.send_response(416)
                self._cors()
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            start, end = rng if rng else (0, size - 1)
            length = max(0, end - start + 1)
            self.send_response(206 if rng else 200)
            self._cors()
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "private, max-age=3600")
            if rng:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.end_headers()
            if self.command == "HEAD" or length == 0:
                return
            with path.open("rb") as f:
                f.seek(start)
                left = length
                while left > 0:
                    chunk = f.read(min(CHUNK, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)

    return Handler


# --- watcher: process new episodes as they appear ------------------------------

def needs_work(entry, ws: Workspace) -> bool:
    ep = build_library(ws, [entry])[0]
    return ep.bundle is None or ep.audio is None or (entry.kind == "video" and ep.video is None)


def _settled(path: Path, min_age_s: float = 90.0) -> bool:
    """A file still being copied or downloaded keeps changing; wait until it's been quiet."""
    try:
        return time.time() - path.stat().st_mtime > min_age_s
    except OSError:
        return False


class Watcher(threading.Thread):
    def __init__(self, ws: Workspace, library: Library, interval: float, process_args: list[str]):
        super().__init__(daemon=True, name="shizen-watch")
        self.ws, self.library, self.interval, self.process_args = ws, library, interval, process_args
        self.failed: dict[str, float] = {}  # path → mtime that failed; retried when the file changes

    def run(self) -> None:
        from .cli import main as cli_main
        from .scan import scan

        while True:
            try:
                entries, _ = scan(self.ws)
                for e in entries:
                    media = self.ws.root / e.path
                    mtime = media.stat().st_mtime
                    if self.failed.get(e.path) == mtime or not _settled(media) or not needs_work(e, self.ws):
                        continue
                    print(f"\n[watch] new or unfinished episode: {e.path}")
                    code = cli_main(["--root", str(self.ws.root), "process", e.path, *self.process_args])
                    if code != 0:
                        self.failed[e.path] = mtime
                        print(f"[watch] couldn't finish {e.path}; will retry if the file changes")
                    self.library.stale()
            except Exception:
                traceback.print_exc()
            time.sleep(self.interval)


def pairing_link(base: str, token: str, app_url: str = APP_URL) -> str:
    # The token goes in the #fragment, which browsers never send to any server.
    return f"{app_url}#media-server={quote(base, safe='')}&token={quote(token, safe='')}"


def serve(
    ws: Workspace,
    *,
    host: str = "127.0.0.1",
    port: int = DEFAULT_PORT,
    extra_origins: tuple[str, ...] = (),
    public_url: str | None = None,
    watch: bool = True,
    watch_interval: float = 300.0,
    process_args: list[str] | None = None,
    rotate_token: bool = False,
) -> int:
    token = load_token(ws, rotate=rotate_token)
    library = Library(ws)
    origins = DEFAULT_ORIGINS + tuple(o.rstrip("/") for o in extra_origins)
    httpd = ThreadingHTTPServer((host, port), make_handler(library, token, origins))
    httpd.daemon_threads = True
    episodes = library.episodes()
    local = f"http://localhost:{port}"
    print(f"SHIZEN media server {__version__} on http://{host}:{port}")
    print(f"  {len(episodes)} episode(s) in media/: " + ", ".join(f"{e.title}{' · ' + e.part_label if e.part_label else ''}" for e in episodes[:6]) + ("…" if len(episodes) > 6 else ""))
    print("\nOpen this once on this PC to connect SHIZEN (it contains the server's key; don't share it):")
    print(f"  {pairing_link(local, token)}")
    if public_url:
        print("\nOn your phone (through Tailscale), open:")
        print(f"  {pairing_link(public_url.rstrip('/'), token)}")
    if watch:
        print(f"\nWatching media/ every {int(watch_interval)} s: new episodes are processed automatically.")
        Watcher(ws, library, watch_interval, process_args or []).start()
    print("Press Ctrl+C to stop.\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")
    finally:
        httpd.server_close()
    return 0
