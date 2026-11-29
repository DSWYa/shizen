from pathlib import Path

import pytest

from shizen_media.paths import Workspace

# Written for the tests; not taken from any real show.
SRT = (
    "﻿1\r\n00:00:01,000 --> 00:00:03,500\r\n（太郎）おはよう！\r\n\r\n"
    "2\r\n00:00:04,000 --> 00:00:07,200\r\n{\\an8}<i>今日は</i>ラーメンを\r\n食べました。\r\n\r\n"
    "3\r\n00:00:07,500 --> 00:00:09,000\r\n［拍手］\r\n"
)


@pytest.fixture
def ws(tmp_path: Path) -> Workspace:
    (tmp_path / "pnpm-workspace.yaml").write_text("packages: []\n")
    (tmp_path / "media" / "anime" / "show").mkdir(parents=True)
    return Workspace(tmp_path)
