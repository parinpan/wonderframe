"""An open sky with a soft sun over the viewer's shoulder."""

from typing import Any

import bpy
from mathutils import Vector

from engine import geometry as g

type Told = dict[str, Any]


def light(scene: bpy.types.Scene, _subject: Vector, _size: float, sky: Told, sun: Told) -> dict[str, g.Solid]:
    """Daylight is the same wherever the subject is, and however large."""
    world = bpy.data.worlds.new("Sky")
    scene.world = world
    world.use_nodes = True
    background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
    colour, power, *_ = background.inputs
    colour.default_value, power.default_value = (*sky["colour"], 1), sky["strength"]
    data = bpy.data.lights.new("Sun", "SUN")
    data.energy, data.angle = sun["power"], sun["softness"]
    shining = g.link(bpy.data.objects.new("Sun", data))
    shining.rotation_euler = Vector(sun["towards"]).to_track_quat("-Z", "Y").to_euler()
    return {"sun": shining}
