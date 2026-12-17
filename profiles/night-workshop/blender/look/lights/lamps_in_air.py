"""Lamps around the subject, in air that has a colour of its own."""

from typing import Any

import bpy
from mathutils import Vector

from ..area_light import area_light


def light(scene: bpy.types.Scene, subject: Vector, size: float, air: dict[str, Any], lamps: dict[str, Any]) -> None:
    """Hang every lamp. Where it is, how large and how strong all grow with the subject."""
    _fill_air(scene, **air)
    for name, lamp in lamps.items():
        location = subject + Vector(lamp["at"]) * size
        hung = area_light(
            name.capitalize(), location, subject, lamp["size"] * size, lamp["power"] * (size * size), lamp["colour"]
        )
        hung.visible_camera = lamp["isSeen"]


def _fill_air(scene: bpy.types.Scene, colour: tuple[float, float, float], strength: float) -> None:
    world = bpy.data.worlds.new("Air")
    scene.world = world
    world.use_nodes = True
    background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
    tint, power, *_ = background.inputs
    tint.default_value, power.default_value = (*colour, 1), strength
