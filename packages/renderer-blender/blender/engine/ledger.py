"""Catches files a shot read without declaring them, which would make its cache key a lie."""

import sys
from pathlib import Path

import bpy


class Ledger:
    def __init__(self, root, declared):
        self.root = Path(root).resolve()
        self.declared = {str(Path(name).resolve()) for name in declared}
        self.opened = set()
        sys.addaudithook(self._note)

    def _note(self, event, arguments):
        if event == "open" and isinstance(arguments[0], str) and "r" in (arguments[1] or "r"):
            self.opened.add(arguments[0])

    def check(self):
        used = set(self.opened)
        used |= {module.__file__ for module in list(sys.modules.values()) if getattr(module, "__file__", None)}
        used |= {bpy.path.abspath(image.filepath) for image in bpy.data.images if image.filepath}
        used |= {bpy.path.abspath(library.filepath) for library in bpy.data.libraries}
        # Bytecode stands for a source file that is already counted; other names are not files at all.
        files = (Path(name).resolve() for name in used if not name.endswith(".pyc"))
        ours = {str(path) for path in files if self.root in path.parents and path.is_file()}
        secret = sorted(ours - self.declared)
        if secret:
            raise RuntimeError("files used but not declared: " + ", ".join(secret))
