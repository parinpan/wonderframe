"""Builds a resource, and holds it to its definition: every name it promised, and no other."""

import importlib
from dataclasses import dataclass
from inspect import signature
from pathlib import Path
from typing import Any, Protocol, Self

import bpy

from .look import Look, Wardrobe
from .model import Model


class Built(Protocol):
    """What `build` returns. One without marks or controls may leave those out."""

    parts: dict[str, list[bpy.types.Object]]
    marks: dict[str, bpy.types.Object]  # where others may stand, and move along
    moving: list[bpy.types.Object]  # everything that `pose` can move

    def pose(self, **controls: float) -> None:
        """Set every control at once. Nothing else may move it."""


@dataclass(frozen=True)
class Product:
    """What came of building one resource."""

    built: Built
    surfaces: frozenset[str]  # what it has with these options


@dataclass(frozen=True)
class Resource:
    """What the engine says of one resource: what draws it, and every name it must then have."""

    id: str
    file: Path
    module: str | None  # for a form in Python, which has `build(look, **options)`
    parts: frozenset[str]
    marks: frozenset[str]
    controls: frozenset[str]
    surfaces: frozenset[str]

    @classmethod
    def from_job(cls, name: str, told: dict[str, Any]) -> Self:
        """Read one of the job's `assets`."""
        names = {kind: frozenset(told[kind]) for kind in ("parts", "marks", "controls", "surfaces")}
        return cls(name, Path(told["file"]), told["module"], **names)

    def build(self, look: Look, options: dict[str, str], worn: dict[str, str]) -> Product:
        """Make it, with each of its surfaces as this look wears it."""
        wardrobe = look.worn(worn)
        built = self._model(wardrobe, options) if self.module is None else self._code(wardrobe, options)
        self._compare("parts", self.parts, built.parts)
        self._compare("marks", self.marks, getattr(built, "marks", {}))
        self._compare("controls", self.controls, _controls_of(built))
        # A wardrobe refuses a surface that nobody promised. With options, one that is missing may belong to another
        # choice, and only whoever builds every one of them can tell.
        if not options:
            self._compare("surfaces", self.surfaces, wardrobe.used)
        return Product(built, frozenset(wardrobe.used))

    def _code(self, look: Wardrobe, options: dict[str, str]) -> Built:
        return importlib.import_module(self.module).build(look, **as_arguments(options))

    def _model(self, look: Wardrobe, options: dict[str, str]) -> Built:
        if options:
            raise ValueError(f"{self.id} offers {', '.join(options)}, and a model is the same whatever is chosen")
        return Model(self.file, look, self.parts, self.marks)

    def _compare(self, kind: str, promised: frozenset[str], found: Any) -> None:  # noqa: ANN401
        missing, extra = sorted(promised - set(found)), sorted(set(found) - promised)
        if missing or extra:
            lacks, adds = ", ".join(missing) or "none", ", ".join(extra) or "none"
            raise ValueError(f"{self.id} is not what its definition says. {kind}: missing {lacks}; undefined {adds}")


def as_arguments[Value](told: dict[str, Value]) -> dict[str, Value]:
    """Turn names such as `lid-open` into ones that Python can have."""
    return {name.replace("-", "_"): value for name, value in told.items()}


def _controls_of(built: Built) -> set[str]:
    if isinstance(built, Model):
        return set(built.clips)
    return {name.replace("_", "-") for name in signature(built.pose).parameters} if hasattr(built, "pose") else set()


def read(job: dict[str, Any]) -> dict[str, Resource]:
    """Every resource a job may build."""
    return {name: Resource.from_job(name, told) for name, told in job["assets"].items()}
