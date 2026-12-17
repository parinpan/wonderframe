"""One hard sun, and almost nothing else."""

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.look import Told

from ..air import fill


def light(scene: bpy.types.Scene, _subject: Vector, _size: float, air: Told, sun: Told) -> dict[str, g.Solid]:
    """In space it is the same everywhere. It shines `towards` somewhere."""
    fill(scene, **air)
    data = bpy.data.lights.new("Sun", "SUN")
    data.energy, data.color, data.angle = sun["power"], sun["colour"], sun["width"]
    shining = g.link(bpy.data.objects.new("Sun", data))
    shining.rotation_euler = Vector(sun["towards"]).to_track_quat("-Z", "Y").to_euler()
    return {"sun": shining}
