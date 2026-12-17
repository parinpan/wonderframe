"""What this renderer asks of a creative profile. The engine has no look of its own.

A profile's Python package publishes a class called `Look` that meets `ProfileLook`.
"""

import math
from dataclasses import dataclass
from typing import Protocol

import bpy
from mathutils import Vector

type Place = tuple[float, float, float]


@dataclass(frozen=True)
class Framing:
    """How a profile looks at a subject."""

    around: float  # degrees
    above: float  # degrees
    focal: float
    fstop: float
    fill: float  # the share of the picture area the subject takes

    @property
    def away(self) -> Vector:
        """The direction from the subject back to the camera."""
        around, above = math.radians(self.around), math.radians(self.above)
        return Vector((math.sin(around) * math.cos(above), -math.cos(around) * math.cos(above), math.sin(above)))


class Look(Protocol):
    """The part a resource may use."""

    def surface(self, role: str, name: str | None = None, **grain: str) -> bpy.types.Material:
        """Find or make the material for a role. Raises KeyError, naming the role, if the look has none."""

    def lamp(self, location: Place, power: float, radius: float) -> None:
        """Place a small practical light."""


class Guide(Protocol):
    """Whatever draws the eye: a lamp that follows the subject, or nothing at all."""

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


class ProfileLook(Look, Protocol):
    """The part the stage uses."""

    framings: dict[str, Framing]
    grade: Grade
    aperture_blades: int
    creep: float  # how much closer each shot drifts from start to end

    def light(self, mood: str, subject: Vector, size: float) -> None:
        """Light a set. `subject` is where the action happens and `size` its rough radius."""

    def attention(self) -> Guide:
        """Make whatever shows the viewer where to look."""
