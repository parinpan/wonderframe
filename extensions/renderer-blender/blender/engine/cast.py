"""The set and everyone on it: built, posed and measured by name."""

from dataclasses import dataclass
from typing import Any

import bpy
from mathutils import Vector

from . import contract
from .look import Look
from .shot import Shot


@dataclass(frozen=True)
class Bounds:
    """Where something is, and its rough radius."""

    centre: Vector
    size: float


class Cast:
    """Every resource a shot uses, under the name the production gave it. The set goes by the name of the stage."""

    def __init__(self, shot: Shot, look: Look) -> None:
        self.shot = shot
        self.members: dict[str, Any] = {
            alias: contract.find(part.id, part.module).build(look, **part.options)
            for alias, part in {shot.name: shot.set, **shot.cast}.items()
        }
        bpy.context.view_layer.update()

    @property
    def mood(self) -> str:
        """The kind of light the set asks for."""
        return contract.find(self.shot.set.id, self.shot.set.module).contract.mood

    def parts(self, target: str) -> list[bpy.types.Object]:
        """Return the objects an anchor such as `lock.pins` stands for."""
        alias, anchor = target.split(".")
        return self.members[alias].anchors[anchor]

    def corners(self, target: str) -> list[Vector]:
        """World-space corners of every part an anchor owns, on the current frame."""
        graph = bpy.context.evaluated_depsgraph_get()
        solids = [part.evaluated_get(graph) for part in self.parts(target)]
        return [solid.matrix_world @ Vector(corner) for solid in solids for corner in solid.bound_box]

    def bounds(self, target: str) -> Bounds:
        """Return the box around an anchor on the current frame."""
        corners = self.corners(target)
        low = Vector(map(min, zip(*corners, strict=True)))
        high = Vector(map(max, zip(*corners, strict=True)))
        return Bounds((low + high) / 2, (high - low).length / 2)

    def animate(self) -> None:
        """Key every moving part on every frame, so the film never depends on playback."""
        for frame in self.shot.keyed_frames:
            for alias, tracks in self.shot.controls.items():
                member = self.members[alias]
                member.pose(**{name: track.at(frame) for name, track in tracks.items()})
                for part in member.moving:
                    _key_part(part, frame)


def _key_part(part: bpy.types.Object, frame: int) -> None:
    for channel in ("location", "rotation_euler", "scale"):
        part.keyframe_insert(channel, frame=frame)
    shapes = getattr(part.data, "shape_keys", None)
    if shapes:
        _rest, *changes = shapes.key_blocks
        for change in changes:
            change.keyframe_insert("value", frame=frame)
