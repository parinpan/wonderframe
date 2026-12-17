"""Runs an owner's checks in Blender: blender --background --factory-startup --python check.py -- <job.json>.

A check is a function called `check_…` in one of the files, and fails by raising. Each starts with an empty scene. The
job names the folders to import from, the folder of every resource, the files, and where to write what went wrong.
"""

import importlib.util
import json
import sys
import traceback
from collections.abc import Callable, Iterator
from pathlib import Path
from types import ModuleType


def main(job: dict) -> None:
    """Run every check, and write one line for each, with what was wrong with it or nothing."""
    sys.path[:0] = job["pythonPath"]
    from engine.rendering import empty_scene  # noqa: PLC0415  found only now
    from run import _name_packages  # noqa: PLC0415

    _name_packages(job["packages"])
    said = {}
    for name, check in _checks([Path(file) for file in job["files"]]):
        empty_scene()
        try:
            check()
            said[name] = ""
        except Exception:  # noqa: BLE001  whatever it is, the others still run
            said[name] = traceback.format_exc()
    Path(job["said"]).write_text(json.dumps(said))


def _checks(files: list[Path]) -> Iterator[tuple[str, Callable[[], None]]]:
    for file in files:
        told = importlib.util.spec_from_file_location(file.stem, file)
        module: ModuleType = importlib.util.module_from_spec(told)
        told.loader.exec_module(module)
        for name, check in vars(module).items():
            if name.startswith("check_"):
                yield f"{file.stem}: {name.removeprefix('check_').replace('_', ' ')}", check


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main(json.loads(Path(sys.argv[sys.argv.index("--") + 1]).read_text()))
