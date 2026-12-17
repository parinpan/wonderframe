"""A small lamp that follows whatever matters now."""

from dataclasses import dataclass

from mathutils import Vector

from engine import geometry as g
from engine.look import Place
from engine.shader import Colour

from ..area_light import area_light


@dataclass(frozen=True)
class Lamp:
    """Held just off the viewer's shoulder."""

    lamp: g.Solid
    offset: Vector

    def key(self, frame: int, look_at: Vector) -> None:
        """Keep it where it is, seen from the subject."""
        self.lamp.location = look_at + self.offset
        self.lamp.keyframe_insert("location", frame=frame)


def make(at: Place, size: float, power: float, colour: Colour) -> Lamp:
    """Make it, pointing at the subject from `at`."""
    offset = Vector(at)
    lamp = area_light("Attention", offset, Vector(), size, power, colour)
    lamp.visible_glossy = False
    return Lamp(lamp, offset)
