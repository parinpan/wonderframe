"""The one shape of lamp this look is lit with."""

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.shader import Colour


def area_light(name: str, location: Vector, target: Vector, size: float, power: float, colour: Colour) -> g.Solid:
    """Hang a round, soft lamp and point it at something."""
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.energy, data.color = "DISK", size, power, colour
    light = g.link(bpy.data.objects.new(name, data))
    light.location = location
    light.rotation_euler = (target - location).to_track_quat("-Z", "Y").to_euler()
    return light
