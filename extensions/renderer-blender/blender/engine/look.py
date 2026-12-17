"""A creative profile, as this renderer reads it. The engine has no look of its own.

Every value comes from the profile's `profile.json`. Its Python package, `look`, holds only recipes:

- `look.surfaces.<recipe>` has `make(piece, **values)`, which returns a material.
- `look.lights.<recipe>` has `light(scene, subject, size, **values)`, which returns its lamps by name. `subject` is
  where the action happens and `size` its rough radius.
- `look.guides.<recipe>` has `make(**values)`, which returns a `Guide`.
"""

import importlib
from collections.abc import Mapping
from dataclasses import dataclass, field
from types import ModuleType
from typing import Any, Protocol, Self

import bpy
from mathutils import Vector

from . import geometry as g
from .fields import Field
from .shader import srgb

type Place = tuple[float, float, float]
type Told = dict[str, Any]


@dataclass(frozen=True)
class Piece:
    """What a surface is made for."""

    name: str
    role: str
    along: str | None = None  # the axis its grain runs on, if it has one
    bends: bool = False  # whether its shape changes, so that patterns must travel with it
    gives: Mapping[str, Field] = field(default_factory=dict)  # what there is to paint with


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


class Wardrobe:
    """A look, as one resource asks it for surfaces. A dressed one gets others than it asks for, and never knows."""

    def __init__(
        self, look: "Look", worn: dict[str, str], promised: Mapping[str, frozenset[str]], lamps: frozenset[str]
    ) -> None:
        self._look, self._worn, self._promised, self._lamps = look, worn, promised, lamps
        self.used: set[str] = set()
        self.lit: set[str] = set()

    def surface(
        self,
        role: str,
        name: str | None = None,
        *,
        along: str | None = None,
        bends: bool = False,
        gives: Mapping[str, Field] | None = None,
    ) -> bpy.types.Material:
        """Find or make the material for a role. A name sets one piece apart, such as a single board."""
        if role not in self._worn:
            raise KeyError(f"its definition does not say that it has a surface for {role}")
        given = gives or {}
        if given.keys() != self._promised[role]:
            told, found = (", ".join(sorted(each)) or "nothing" for each in (self._promised[role], given))
            raise ValueError(f"its definition says that its surface for {role} gives {told}, and it gives {found}")
        self.used.add(role)
        worn = self._worn[role]
        return self._look.surface(Piece(name or worn, worn, along, bends, given))

    def lamp(self, role: str, at: Place, power: float, radius: float, parent: g.Solid | None = None) -> g.Solid | None:
        """Make a small light that shines every way, if this look has any for that."""
        self._light(role)
        light = self._look.lamp(role, "POINT", {"energy": power, "shadow_soft_size": radius}, parent)
        if light:
            light.location = at
        return light

    def sun(
        self, role: str, towards: Place, strength: float, angle: float, parent: g.Solid | None = None, *, only: g.Solid
    ) -> g.Solid | None:
        """Make a light from far away, if this look has any for that. It reaches nothing but what stands on `only`."""
        self._light(role)
        light = self._look.lamp(role, "SUN", {"energy": strength, "angle": angle}, parent)
        if light:
            light.rotation_euler = Vector(towards).to_track_quat("-Z", "Y").to_euler()
            self._look.aimed.append((light, only))
        return light

    def _light(self, role: str) -> None:
        if role not in self._lamps:
            raise KeyError(f"its definition does not say that it has a lamp for {role}")
        self.lit.add(role)


class Look:
    """What the stage may ask of a profile. It holds only what this shot uses."""

    def __init__(self, scene: bpy.types.Scene, told: Told) -> None:
        self.scene = scene
        self.grade = Grade.from_told(told["grade"])
        self.aperture_blades: int = told["apertureBlades"]
        self._told = _painted(told)
        self._made: dict[tuple, bpy.types.Material] = {}
        # Lights that shine on one thing only, and what that has to stand on. Nothing stands there until all is built.
        self.aimed: list[tuple[g.Solid, g.Solid]] = []

    def worn(self, surfaces: dict[str, str], promised: Mapping[str, frozenset[str]], lamps: frozenset[str]) -> Wardrobe:
        """Return what one resource may ask for: what its own surfaces are for, what each gives, and its lamps."""
        return Wardrobe(self, surfaces, promised, lamps)

    def surface(self, piece: Piece) -> bpy.types.Material:
        """Find or make the material for a piece. Two that are told the same share one."""
        # By role too, so that two things with a board of the same name may be of different wood.
        key = (piece.role, piece.name, piece.along, piece.bends, *sorted(piece.gives.items()))
        if key not in self._made:
            recipe, values = _recipe("surfaces", self._told["surfaces"][piece.role])
            self._made[key] = recipe.make(piece, **values)
        return self._made[key]

    def lamp(self, role: str, kind: str, told: dict[str, float], parent: g.Solid | None) -> g.Solid | None:
        """Make a light that a resource brings along, in this look's colour, if it has one for that."""
        its = self._told["lamps"][role]
        if its is None:
            return None
        data = bpy.data.lights.new(role, kind)
        data.color = its["colour"]
        for name, value in told.items():
            setattr(data, name, value)
        return g.link(bpy.data.objects.new(role, data), parent)

    def light(self, subject: Vector, size: float) -> dict[str, g.Solid]:
        """Light the stage as the film asked, if it asked for any, and return each lamp by its name."""
        if self._told["light"] is None:
            return {}
        recipe, values = _recipe("lights", self._told["light"])
        return recipe.light(self.scene, subject, size, **values)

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
