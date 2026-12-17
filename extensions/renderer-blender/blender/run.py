"""Entry point: blender --background --factory-startup --python run.py -- <job.json>.

A job names a command in `engine`, the folders to import from, and its own arguments.
"""

import importlib
import json
import sys
import time
import traceback
from pathlib import Path


def main(job_file: Path, started: float) -> None:
    """Run one job. Each command is a module in `engine` with its own `main`."""
    job = json.loads(job_file.read_text())
    sys.path[:0] = job["pythonPath"]
    importlib.import_module(f"engine.{job['command']}").main(job, started)


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    try:
        main(Path(sys.argv[sys.argv.index("--") + 1]), time.time())
    except Exception:  # noqa: BLE001  Blender would carry on and report success
        traceback.print_exc()
        sys.exit(1)
