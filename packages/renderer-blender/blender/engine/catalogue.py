"""Lists every resource's contract, so productions can be checked before Blender starts."""

import importlib
import pkgutil
from pathlib import Path
from typing import Any

import library

from .contract import REGISTERED, ROLES
from .files import write_json


def main(job: dict[str, Any], _started: float) -> None:
    """Import the whole library and write down what it promises."""
    for module in pkgutil.walk_packages(library.__path__, "library."):
        importlib.import_module(module.name)
    resources = [REGISTERED[name].as_row() for name in sorted(REGISTERED)]
    write_json(Path(job["out"]), {"sourceHash": job["sourceHash"], "roles": ROLES, "resources": resources}, indent=2)
