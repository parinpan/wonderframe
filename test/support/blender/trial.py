"""A look that only shows numbers, for checks: what a resource gives to paint with can be read off the picture."""

import sys
import tempfile
from collections.abc import Iterable
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

import bpy
from mathutils import Vector

from engine.fields import Field
from engine.look import Look, Piece, Wardrobe
from engine.shader import Shader

GRADE = {
    "viewTransform": "Raw",
    "contrast": "None",
    "shutter": 0,
    "bloomStrength": 0,
    "bloomSize": 0,
    "bloomThreshold": 1,
}
SIDE = 8  # pixels


def glow(field: Field | float) -> bpy.types.Material:
    """Make a material as bright as a number, whatever light there is."""
    shader = Shader("Glow")
    strength = field if isinstance(field, int | float) else field.socket(shader)
    light = shader.node("ShaderNodeEmission", Strength=strength)
    shader.node("ShaderNodeOutputMaterial", Surface=light.outputs[0])
    return shader.material


def look(surfaces: Iterable[str] = (), lamps: Iterable[str] = ()) -> Look:
    """Make a look that has these and nothing else. A surface glows as much as `shows`, or not at all."""
    recipe = ModuleType("look.surfaces.glow")
    recipe.make = _make
    for name in ("look", "look.surfaces"):
        sys.modules.setdefault(name, ModuleType(name)).__path__ = []
    sys.modules["look.surfaces.glow"] = recipe
    told: dict[str, Any] = {"grade": GRADE, "apertureBlades": 0, "light": None, "guide": None}
    told["surfaces"] = {role: {"recipe": "glow"} for role in surfaces}
    told["lamps"] = {role: {"colour": "#ffffff"} for role in lamps}
    return Look(bpy.context.scene, told)


def _make(piece: Piece) -> bpy.types.Material:
    material = glow(0)
    material["gives"] = sorted(piece.gives)
    return material


def wardrobe(surfaces: dict[str, frozenset[str]], lamps: Iterable[str] = ()) -> Wardrobe:
    """Make what a resource is given, with a surface for each role and a lamp for each."""
    return look(surfaces, lamps).worn({role: role for role in surfaces}, surfaces, frozenset(lamps))


def brightness(towards: Vector, reach: float) -> float:
    """Photograph whatever is at the origin, from outside it, and return how bright the middle is."""
    scene = bpy.context.scene
    lens = bpy.data.cameras.new("Trial")
    lens.type, lens.ortho_scale, lens.clip_end = "ORTHO", reach * 0.02, reach * 10
    camera = bpy.data.objects.new("Trial", lens)
    scene.collection.objects.link(camera)
    camera.location = towards.normalized() * reach * 3
    camera.rotation_euler = (-towards).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    render = scene.render
    render.engine, scene.cycles.samples, scene.cycles.use_denoising = "CYCLES", 1, False
    render.resolution_x = render.resolution_y = SIDE
    render.image_settings.file_format, render.image_settings.color_depth = "OPEN_EXR", "32"
    with tempfile.TemporaryDirectory() as folder:
        render.filepath = str(Path(folder) / "trial.exr")
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(render.filepath)
        image.colorspace_settings.name = "Non-Color"
        pixels = list(image.pixels)
    bpy.data.images.remove(image)
    bpy.data.objects.remove(camera)
    middle = (SIDE // 2 * SIDE + SIDE // 2) * 4
    return pixels[middle]


def near(found: float, expected: float, within: float) -> None:
    """Refuse a number that is too far off."""
    if abs(found - expected) > within:
        raise AssertionError(f"{found} is not within {within} of {expected}")


def refused(make: Any, why: str) -> None:  # noqa: ANN401
    """Expect something to fail, and to say why."""
    try:
        make()
    except (KeyError, ValueError) as error:
        if why in str(error):
            return
        raise
    raise AssertionError(f"nobody said {why!r}")


def stand_in(**told: Any) -> SimpleNamespace:  # noqa: ANN401
    """Make something with only what one method reads."""
    return SimpleNamespace(**told)
