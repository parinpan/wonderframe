"""Working a finished shape: cutting it open, and treating the edges and faces that leaves."""

import math
from collections.abc import Sequence

import bpy

from .geometry import Solid, link
from .values import Technical, Tuning


def solid_from(curve: Solid, name: str) -> Solid:
    """Replace a curve with the solid it draws, so it can be cut."""
    bpy.context.view_layer.update()
    data = bpy.data.meshes.new_from_object(curve.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(curve)
    return link(bpy.data.objects.new(name, data))


def carve(solid: Solid, cutters: Sequence[Solid], keep: Solid | None = None) -> None:
    """Cut holes in a solid and bake the result. `keep` trims it to a box first. Cutters are used up."""
    steps = [(cutter, "DIFFERENCE") for cutter in cutters]
    if keep:
        steps.insert(0, (keep, "INTERSECT"))
    for tool, operation in steps:
        modifier = solid.modifiers.new("Carve", "BOOLEAN")
        modifier.solver, modifier.operation, modifier.object = "EXACT", operation, tool
    _bake(solid)
    for tool, _ in steps:
        bpy.data.objects.remove(tool)


def dress_edges(solid: Solid, width: float, angle: float) -> None:
    """Break edges sharper than `angle` degrees so they catch light, and keep flat faces flat."""
    sharpen(solid, angle)
    modifier = solid.modifiers.new("Edges", "BEVEL")
    modifier.width, modifier.segments, modifier.harden_normals = width, Tuning.DRESSED_SEGMENTS, True
    modifier.limit_method, modifier.angle_limit = "ANGLE", math.radians(angle)


def sharpen(solid: Solid, angle: float) -> None:
    """Shade edges sharper than `angle` degrees as edges, not curves."""
    solid.data.set_sharp_from_angle(angle=math.radians(angle))


def paint_section(solid: Solid, material: bpy.types.Material, *, faces_viewer: bool = True) -> None:
    """Give the flat face left by a cut at y = 0 its own surface, as cutaway models do."""
    solid.data.materials.append(material)
    index = len(solid.data.materials) - 1
    towards = -1 if faces_viewer else 1
    for face in solid.data.polygons:
        if abs(face.center.y) < Technical.ON_THE_CUT and face.normal.y * towards > Technical.FACING_THE_CUT:
            face.material_index = index


def _bake(solid: Solid) -> None:
    """Make the shape its modifiers give it permanent."""
    bpy.context.view_layer.update()
    baked = bpy.data.meshes.new_from_object(solid.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    solid.modifiers.clear()
    solid.data = baked
