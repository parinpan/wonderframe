"""Catches files a shot read without declaring them, which would make its cache key a lie."""

import re
import sys
from collections.abc import Iterable
from pathlib import Path

import bpy

# What comes with the computer or with Blender, and changes only when they do. The key covers Blender by its build,
# and every run starts with an empty folder for Blender's own settings.
SYSTEM = tuple(Path(name) for name in ("/System", "/usr/lib", "/usr/share", "/lib", "/dev", "/proc", "C:/Windows"))
# Importers read files where nothing can watch them, so only the engine may call one.
UNWATCHED = re.compile(r"\bops\.(\w+\.\w*import|import_)\w*")
ENGINE = Path(__file__).resolve().parent


class Ledger:
    """Notes every file opened from the moment it is created, wherever it is."""

    def __init__(self, declared: Iterable[str]) -> None:
        self.declared = {Path(name).resolve() for name in declared}
        blender = (sys.prefix, sys.base_prefix, *map(bpy.utils.resource_path, ("LOCAL", "SYSTEM", "USER")))
        self.elsewhere = (*SYSTEM, *(Path(name).resolve() for name in blender if name))
        self.opened: set[str] = set()
        sys.addaudithook(self._note)

    def check(self) -> None:
        """Stop the render if it used any file that was not declared."""
        undeclared = sorted(str(path) for path in self._files_used() - self.declared)
        if undeclared:
            raise RuntimeError("files used but not declared: " + ", ".join(undeclared))
        importers = sorted(str(path) for path in self.declared if _calls_importer(path))
        if importers:
            raise RuntimeError("Blender's importers read files that cannot be watched: " + ", ".join(importers))

    def _files_used(self) -> set[Path]:
        # Bytecode stands for a source file that is already counted.
        paths = (Path(name).resolve() for name in self._used_names() if not name.endswith(".pyc"))
        return {path for path in paths if path.is_file() and not any(map(path.is_relative_to, self.elsewhere))}

    def _used_names(self) -> set[str]:
        modules = {module.__file__ for module in list(sys.modules.values()) if getattr(module, "__file__", None)}
        data = bpy.data
        files = (data.images, data.libraries, data.fonts, data.sounds, data.volumes, data.cache_files)
        linked = (*files, data.movieclips, data.texts)
        loaded = {bpy.path.abspath(block.filepath) for blocks in linked for block in blocks if block.filepath}
        return self.opened | modules | loaded

    def _note(self, event: str, arguments: tuple) -> None:
        if event != "open":
            return
        name, mode, *_ = arguments
        if isinstance(name, str) and "r" in (mode or "r"):
            self.opened.add(name)


def _calls_importer(path: Path) -> bool:
    return path.suffix == ".py" and ENGINE not in path.parents and bool(UNWATCHED.search(path.read_text()))
