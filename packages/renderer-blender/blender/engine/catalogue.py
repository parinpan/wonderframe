"""Lists every resource's contract, so productions can be checked before Blender starts."""

import importlib
import json
import pkgutil

import library

from .contract import ROLES, as_rows


def main(job, started):
    for module in pkgutil.walk_packages(library.__path__, "library."):
        importlib.import_module(module.name)
    with open(job["out"], "w") as out:
        json.dump({"roles": ROLES, "resources": as_rows()}, out, indent=2)
        out.write("\n")
