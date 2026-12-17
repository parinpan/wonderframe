"""Handing finished files to the cache, so that a half-written one can never be taken for a whole one."""

import hashlib
import os
from pathlib import Path
from uuid import uuid4

PNG_END = b"IEND\xaeB`\x82"


class OrphanedError(RuntimeError):
    """Whoever started this render has gone."""


class Publisher:
    """Puts files in one cache entry. Each carries its own hash in its name: `0012-<sha256>.png`."""

    def __init__(self, folder: str, work: str) -> None:
        self.folder, self.work = Path(folder), Path(work)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.starter = os.getppid()

    def draft(self, name: str) -> Path:
        """Name a private place to write a file before it is published."""
        return self.work / f"{uuid4()}{Path(name).suffix}"

    def publish(self, draft: Path, name: str) -> None:
        """Move a finished file into the cache, together with its hash, in one step."""
        if os.getppid() != self.starter:
            raise OrphanedError("the command that wanted this has stopped")
        if draft.suffix == ".png" and not draft.read_bytes().endswith(PNG_END):
            raise RuntimeError(f"{name} was not written whole; is the disk full?")
        with draft.open("rb") as written:
            sha256 = hashlib.file_digest(written, "sha256").hexdigest()
        wanted = Path(name)
        draft.replace(self.folder / f"{wanted.stem}-{sha256}{wanted.suffix}")
