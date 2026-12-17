"""One soft sun in an open sky."""

import bpy
from mathutils import Vector

from engine import geometry as g


def light(scene: bpy.types.Scene, _subject: Vector, _size: float, power: float) -> dict[str, g.Solid]:
    """Shine everywhere alike."""
    world = bpy.data.worlds.new("Sky")
    scene.world = world
    world.use_nodes = True
    data = bpy.data.lights.new("Sun", "SUN")
    data.energy, data.angle = power, 0.3
    sun = g.link(bpy.data.objects.new("Sun", data))
    sun.rotation_euler = Vector((0.5, 1.0, -1.1)).to_track_quat("-Z", "Y").to_euler()
    return {"sun": sun}
