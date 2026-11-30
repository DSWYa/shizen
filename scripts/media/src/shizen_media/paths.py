"""Repository-relative paths. The pipeline only reads media/ (and generated/) and only writes generated/."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


class PathError(ValueError):
    """A path outside the directories the pipeline is allowed to touch."""


def find_repo_root(start: Path | None = None) -> Path:
    """Walk up from `start` (default: cwd) to the folder holding pnpm-workspace.yaml."""
    here = (start or Path.cwd()).resolve()
    for candidate in (here, *here.parents):
        if (candidate / "pnpm-workspace.yaml").is_file():
            return candidate
    raise PathError(
        f"Could not find the SHIZEN repo root above {here}. Run from inside the repo or pass --root."
    )


@dataclass(frozen=True)
class Workspace:
    root: Path

    @property
    def media(self) -> Path:
        return self.root / "media"

    @property
    def generated(self) -> Path:
        return self.root / "generated"

    @property
    def transcripts(self) -> Path:
        return self.generated / "transcripts"

    @property
    def clips(self) -> Path:
        return self.generated / "clips"

    @property
    def bundles(self) -> Path:
        return self.generated / "bundles"

    @property
    def audio(self) -> Path:
        return self.generated / "audio"

    @property
    def audio_packs(self) -> Path:
        return self.generated / "audio-packs"

    @property
    def proxies(self) -> Path:
        return self.generated / "proxies"

    def resolve_input(self, path: str | Path, *, allow_generated: bool = False) -> Path:
        """Resolve a user-supplied input path; it must live under media/ (or generated/)."""
        p = Path(path)
        if not p.is_absolute():
            # Accept paths relative to the cwd first, then to the repo root.
            cwd_p = (Path.cwd() / p).resolve()
            p = cwd_p if cwd_p.exists() else (self.root / p).resolve()
        else:
            p = p.resolve()
        allowed = [self.media.resolve()] + ([self.generated.resolve()] if allow_generated else [])
        if not any(p.is_relative_to(a) for a in allowed):
            where = "media/ or generated/" if allow_generated else "media/"
            raise PathError(f"{p} is outside {where}. Put the file under {where} in the repo first.")
        if not p.is_file():
            raise PathError(f"File not found: {p}")
        return p

    def output_dir(self, sub: Path) -> Path:
        sub = sub.resolve()
        if not sub.is_relative_to(self.generated.resolve()):
            raise PathError(f"Refusing to write outside generated/: {sub}")
        sub.mkdir(parents=True, exist_ok=True)
        return sub

    def mirror(self, sub: Path, src: Path) -> Path:
        """Output folder under `sub` that mirrors where `src` lives, so media/anime/show-a/ep01.mkv
        and media/anime/show-b/ep01.mkv never write the same file. A source already under
        generated/<x>/ (e.g. a transcript) mirrors its path below generated/<x>/."""
        src = src.resolve()
        rel = Path()
        media = self.media.resolve()
        if src.is_relative_to(media):
            rel = src.parent.relative_to(media)
        else:
            gen = self.generated.resolve()
            if src.is_relative_to(gen):
                parts = src.parent.relative_to(gen).parts
                rel = Path(*parts[1:]) if len(parts) > 1 else Path()
        return self.output_dir(sub / rel)

    def rel(self, path: Path) -> str:
        """Repo-relative POSIX path for display / JSON."""
        try:
            return path.resolve().relative_to(self.root.resolve()).as_posix()
        except ValueError:
            return path.name
