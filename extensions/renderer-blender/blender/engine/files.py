"""Writing files that other programs wait for."""

import json
from pathlib import Path

from .values import Tuning


def write_json(path: Path, content: object, indent: int | None = None) -> None:
    """Write under a partial name first, so an interrupted write is never mistaken for a result."""
    partial = path.with_name(f"partial-{path.name}")
    partial.write_text(json.dumps(content, indent=indent) + "\n")
    partial.replace(path)


def tidy(number: float) -> float:
    """Round a measurement to what is worth reading."""
    return round(number, Tuning.REPORT_DECIMALS)
