"""Checks the survey's estimates against real pixels, for a few frames of a shot."""

from pathlib import Path
from typing import Any

import bpy

from . import rendering
from .files import tidy
from .sightlines import SightLines
from .stage import Stage
from .values import Technical, Tuning

CHOSEN, OTHER = (1, 1, 1, 1), (0, 0, 0, 1)


def calibrate(stage: Stage, folder: Path) -> list[dict[str, Any]]:
    """Compare the two answers for every watched part at the start, middle and end."""
    _draw_flat(stage.scene)
    mask = folder / f"partial-mask-{stage.shot.id}.png"
    frames = (0, stage.shot.frames // 2, stage.shot.last_frame)
    rows = [_compare(stage, target, frame, mask) for frame in frames for target in stage.shot.watch]
    mask.unlink(missing_ok=True)
    return [row for row in rows if row]


def _compare(stage: Stage, target: str, frame: int, mask: Path) -> dict[str, Any] | None:
    solids = [thing for thing in stage.scene.objects if thing.type in {"MESH", "CURVE"}]
    chosen = set(stage.cast.parts(target))
    for solid in solids:
        solid.color = CHOSEN if solid in chosen else OTHER
        solid.hide_render = solid not in chosen
    alone = _count_white(stage.scene, frame, mask)
    for solid in solids:
        solid.hide_render = False
    if not alone:
        return None
    in_place = _count_white(stage.scene, frame, mask)
    stage.scene.frame_set(frame)
    rays = SightLines(stage).hidden_share(target)
    return {"frame": frame, "part": target, "rays": tidy(rays), "pixels": tidy(1 - in_place / alone)}


def _draw_flat(scene: bpy.types.Scene) -> None:
    rendering.use_workbench(scene)
    shading = scene.display.shading
    shading.light, shading.color_type = "FLAT", "OBJECT"
    shading.show_cavity = shading.show_object_outline = shading.show_shadows = False
    scene.display.render_aa = "OFF"
    scene.render.resolution_percentage = Tuning.MASK_PERCENT


def _count_white(scene: bpy.types.Scene, frame: int, mask: Path) -> int:
    rendering.render_still(scene, mask, frame)
    image = bpy.data.images.load(str(mask), check_existing=False)
    pixels = image.pixels[:]
    bpy.data.images.remove(image)
    red, green = pixels[0 :: Technical.CHANNELS], pixels[1 :: Technical.CHANNELS]
    return sum(1 for r, g in zip(red, green, strict=True) if r > Technical.WHITE and g > Technical.WHITE)
