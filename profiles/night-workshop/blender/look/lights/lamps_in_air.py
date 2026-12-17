"""Lamps around the subject, in air that has a colour of its own."""

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.look import Told

from ..air import fill
from ..area_light import area_light


def light(scene: bpy.types.Scene, subject: Vector, size: float, air: Told, lamps: Told) -> dict[str, g.Solid]:
    """Hang every lamp.

    Where one is, how large and how strong all grow with the subject. One with `isFixed` is for the place instead: it
    stays where it is, whoever is there.
    """
    fill(scene, **air)
    return {
        name: _hung(name, lamp, Vector(), 1) if lamp.get("isFixed") else _hung(name, lamp, subject, size)
        for name, lamp in lamps.items()
    }


def _hung(name: str, lamp: Told, middle: Vector, size: float) -> g.Solid:
    place, target = (middle + Vector(lamp.get(what, (0, 0, 0))) * size for what in ("at", "aim"))
    light = area_light(
        name.capitalize(), place, target, lamp["size"] * size, lamp["power"] * (size * size), lamp["colour"]
    )
    light.visible_camera, light.visible_glossy = lamp["isSeen"], lamp["isMirrored"]
    return light
