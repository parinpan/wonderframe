"""What a resource gives a look to paint with, besides its shape: a number from 0 to 1 for every spot of a surface."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from .geometry import Point
from .shader import Shader, Socket


class Field(Protocol):
    """One of them, however it is kept."""

    def socket(self, shader: Shader) -> Socket:
        """Read it in a material."""


@dataclass(frozen=True)
class Mapped:
    """In one channel of a map of a whole globe, which is read by direction from its middle."""

    image: str
    channel: int = 0

    def socket(self, shader: Shader) -> Socket:
        """Read the map once, however many of its channels are used."""
        return shader.once(("map", self.image), lambda: _channels(shader, self.image))[self.channel]


@dataclass(frozen=True)
class Kept:
    """With every point of the mesh, under this name."""

    name: str

    def socket(self, shader: Shader) -> Socket:
        """Read it between the points."""
        return shader.node("ShaderNodeAttribute", {"attribute_name": self.name}).outputs["Fac"]


@dataclass(frozen=True)
class Near:
    """Worked out from how near a spot is to any of these. 1 within `full` of one, and 0 beyond `reach`."""

    points: tuple[tuple[float, float, float], ...]
    reach: float
    full: float

    def socket(self, shader: Shader) -> Socket:
        """Take the nearest."""
        return shader.largest([self._near(shader, point) for point in self.points])

    def _near(self, shader: Shader, point: Point) -> Socket:
        spot = shader.position()
        distance = shader.node("ShaderNodeVectorMath", {"operation": "DISTANCE"}, _0=spot, _1=tuple(point))
        ease = {"interpolation_type": "SMOOTHERSTEP"}
        ends = {"From_Min": self.reach, "From_Max": self.full}
        return shader.node("ShaderNodeMapRange", ease, Value=distance.outputs["Value"], **ends).outputs[0]


def _channels(shader: Shader, image: str) -> Sequence[Socket]:
    # Blender centres such a map on +X and runs west, so Y is mirrored.
    direction = shader.node("ShaderNodeMapping", {"vector_type": "POINT"}, Vector=shader.position(), Scale=(1, -1, 1))
    told = {"image": shader.image(image), "interpolation": "Cubic"}
    colour = shader.node("ShaderNodeTexEnvironment", told, Vector=direction.outputs[0]).outputs[0]
    return shader.node("ShaderNodeSeparateColor", Color=colour).outputs
