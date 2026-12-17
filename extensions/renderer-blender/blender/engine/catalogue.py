"""Lists what every resource in one asset pack promises, so films can be checked before Blender starts."""

import importlib
import pkgutil
from pathlib import Path
from typing import Any

from .contract import REGISTERED
from .files import write_json


def main(job: dict[str, Any], _started: float) -> None:
    """Import the whole pack and write down its contracts."""
    pack = importlib.import_module(job["pack"])
    for module in pkgutil.walk_packages(pack.__path__, f"{pack.__name__}."):
        importlib.import_module(module.name)
    resources = [REGISTERED[name].as_row() for name in sorted(REGISTERED)]
    write_json(Path(job["out"]), resources)
