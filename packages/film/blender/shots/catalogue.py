"""Writes the creative library's index from the @resource tags."""

import importlib
import json
import pkgutil

import assets
import kit
import shots
from kit.resource import as_rows


def main(arguments):
    for package in (kit, assets, shots):
        for module in pkgutil.iter_modules(package.__path__, f"{package.__name__}."):
            importlib.import_module(module.name)
    with open(arguments[0], "w") as out:
        json.dump(as_rows(), out, indent=2)
        out.write("\n")
    print(f"WF {len(as_rows())} resources catalogued")
