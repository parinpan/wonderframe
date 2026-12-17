"""A creative profile, as this renderer reads it. The engine has no look of its own.

Every value comes from the profile's `profile.json`. Its Python package, `look`, holds only recipes:

- `look.surfaces.<recipe>` has `make(piece, **values)`, which returns a material.
- `look.lights.<recipe>` has `light(scene, subject, size, **values)`. `subject` is where the action happens and `size`
  its rough radius.
- `look.guides.<recipe>` has `make(**values)`, which returns a `Guide`.
"""

import importlib
from dataclasses import dataclass
from types import ModuleType
from typing import Any, Protocol, Self

import bpy
from mathutils import Vector

from . import geometry as g
from .shader import srgb

type Place = tuple[float, float, float]
type Told = dict[str, Any]


@dataclass(frozen=True)
class Piece:
    """What a surface is made for."""

    name: str
    role: str
    along: str | None = None  # the axis its grain runs on, if it has one


class Guide(Protocol):
    """Whatever draws the eye, such as a lamp that follows the subject."""

    def key(self, frame: int, look_at: Vector) -> None:
        """Set it for a frame."""


@dataclass(frozen=True)
class Grade:
    """How light becomes a picture."""

    view_transform: str
    contrast: str
    shutter: float  # of a frame
    bloom_strength: float
    bloom_size: float
    bloom_threshold: float

    @classmethod
    def from_told(cls, told: Told) -> Self:
        """Read it as the profile writes it."""
        return cls(
            view_transform=told["viewTransform"],
            contrast=told["contrast"],
            shutter=told["shutter"],
            bloom_strength=told["bloomStrength"],
            bloom_size=told["bloomSize"],
            bloom_threshold=told["bloomThreshold"],
        )


class Look:
    """What a resource and the stage may ask of a profile. It holds only what this shot uses."""

    def __init__(self, scene: bpy.types.Scene, told: Told) -> None:
        self.scene = scene
        self.grade = Grade.from_told(told["grade"])
        self.aperture_blades: int = told["apertureBlades"]
        self._told = _painted(told)
        self._made: dict[str, bpy.types.Material] = {}

    def surface(self, role: str, name: str | None = None, *, along: str | None = None) -> bpy.types.Material:
        """Find or make the material for a role. A name sets one piece apart, such as a single board."""
        if role not in self._told["surfaces"]:
            raise KeyError(f"no resource in this shot says that it has a surface for {role}")
        piece = Piece(name or role, role, along)
        if piece.name not in self._made:
            recipe, values = _recipe("surfaces", self._told["surfaces"][role])
            self._made[piece.name] = recipe.make(piece, **values)
        return self._made[piece.name]

    def lamp(self, location: Place, power: float, radius: float) -> None:
        """Place a small practical light, if this look has any."""
        lamps = self._told["lamps"]
        if lamps is None:
            return
        data = bpy.data.lights.new("Lamp", "POINT")
        data.energy, data.color, data.shadow_soft_size = power, lamps["colour"], radius
        g.link(bpy.data.objects.new("Lamp", data)).location = location

    def light(self, subject: Vector, size: float) -> None:
        """Light the stage as the film asked, if it asked for any."""
        if self._told["light"] is not None:
            recipe, values = _recipe("lights", self._told["light"])
            recipe.light(self.scene, subject, size, **values)

    def guide(self) -> Guide | None:
        """Make what the film asked for to draw the eye, if this look answers with anything."""
        if self._told["guide"] is None:
            return None
        recipe, values = _recipe("guides", self._told["guide"])
        return recipe.make(**values)


def _recipe(kind: str, told: Told) -> tuple[ModuleType, Told]:
    values = dict(told)
    name = values.pop("recipe").replace("-", "_")
    return importlib.import_module(f"look.{kind}.{name}"), values


def _painted(value: Any) -> Any:  # noqa: ANN401
    """Turn every colour into linear light. A `dim` beside it darkens it without changing its hue."""
    if isinstance(value, list):
        return [_painted(item) for item in value]
    if not isinstance(value, dict):
        return value
    told = {name: _painted(item) for name, item in value.items()}
    if "colour" in told:
        colour = srgb(told["colour"]) if isinstance(told["colour"], str) else told["colour"]
        amount = told.pop("dim", 1)
        told["colour"] = tuple(channel * amount for channel in colour)
    return told
