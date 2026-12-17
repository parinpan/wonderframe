"""Catches files a shot read without declaring them, which would make its cache key a lie."""

import sys
from collections.abc import Iterable
from pathlib import Path

import bpy


class Ledger:
    """Notes every file opened from the moment it is created."""

    def __init__(self, root: str, declared: Iterable[str]) -> None:
        self.root = Path(root).resolve()
        self.declared = {Path(name).resolve() for name in declared}
        self.opened: set[str] = set()
        sys.addaudithook(self._note)

    def check(self) -> None:
        """Stop the render if the project's own files were used without being declared."""
        undeclared = sorted(str(path) for path in self._project_files() - self.declared)
        if undeclared:
            raise RuntimeError("files used but not declared: " + ", ".join(undeclared))

    def _project_files(self) -> set[Path]:
        # Bytecode stands for a source file that is already counted.
        paths = (Path(name).resolve() for name in self._used_names() if not name.endswith(".pyc"))
        return {path for path in paths if self.root in path.parents and path.is_file()}

    def _used_names(self) -> set[str]:
        modules = {module.__file__ for module in list(sys.modules.values()) if getattr(module, "__file__", None)}
        images = {bpy.path.abspath(image.filepath) for image in bpy.data.images if image.filepath}
        libraries = {bpy.path.abspath(linked.filepath) for linked in bpy.data.libraries}
        return self.opened | modules | images | libraries

    def _note(self, event: str, arguments: tuple) -> None:
        if event != "open":
            return
        name, mode, *_ = arguments
        if isinstance(name, str) and "r" in (mode or "r"):
            self.opened.add(name)
