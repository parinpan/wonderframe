"""Entry point: blender --background --factory-startup --python run.py -- <job.json>.

A job names a command in `engine`, the folders to import from, the folder of each resource, and its own arguments.
"""

import importlib
import json
import sys
import time
import traceback
from pathlib import Path
from types import ModuleType


def main(job_file: Path, started: float) -> None:
    """Run one job. Each command is a module in `engine` with its own `main`."""
    job = json.loads(job_file.read_text())
    sys.path[:0] = job["pythonPath"]
    _name_packages(job["packages"])
    importlib.import_module(f"engine.{job['command']}").main(job, started)


def _name_packages(folders: dict[str, str]) -> None:
    """Make each resource importable as `assets.<owner>.<name>`, wherever it is, and nothing else beside it."""
    for name, folder in folders.items():
        owner, _, _ = name.rpartition(".")
        for package, path in (("assets", []), (owner, []), (name, [folder])):
            module = sys.modules.setdefault(package, ModuleType(package))
            module.__path__ = path


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    try:
        main(Path(sys.argv[sys.argv.index("--") + 1]), time.time())
    except Exception:  # noqa: BLE001  Blender would carry on and report success
        traceback.print_exc()
        sys.exit(1)
