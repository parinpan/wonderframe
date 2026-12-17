"""Everyone on a stage, the set included: built, put where they stand, posed and measured by name."""

import math
from dataclasses import dataclass

import bpy
from mathutils import Vector

from . import geometry as g
from .look import Look
from .resources import Built, Resource, as_arguments
from .shot import Shot, Stand


@dataclass(frozen=True)
class Bounds:
    """Where something is, and its rough radius."""

    centre: Vector
    size: float


class Cast:
    """Every shape in a shot, by its path: the set by the stage's name, and what a shape contains by a longer one."""

    def __init__(self, shot: Shot, look: Look, resources: dict[str, Resource]) -> None:
        self.shot = shot
        self.members: dict[str, Built] = {}
        loose: dict[str, list[bpy.types.Object]] = {}
        for path, piece in shot.cast.items():
            before = set(bpy.data.objects)
            self.members[path] = resources[piece.id].build(look, piece.options, piece.surfaces).built
            loose[path] = [thing for thing in bpy.data.objects if thing not in before and thing.parent is None]
        for path, piece in shot.cast.items():
            if piece.stand:
                self._stand(path, loose[path], piece.stand)
        bpy.context.view_layer.update()

    def parts(self, target: str) -> list[bpy.types.Object]:
        """Return the objects that a part such as `lock.pins` stands for."""
        path, part = target.rsplit(".", 1)
        return self.members[path].parts[part]

    def corners(self, target: str) -> list[Vector]:
        """World-space corners of everything a part consists of, on the current frame."""
        graph = bpy.context.evaluated_depsgraph_get()
        solids = [part.evaluated_get(graph) for part in self.parts(target)]
        return [solid.matrix_world @ Vector(corner) for solid in solids for corner in solid.bound_box]

    def bounds(self, target: str) -> Bounds:
        """Return the box around a part on the current frame."""
        corners = self.corners(target)
        low = Vector(map(min, zip(*corners, strict=True)))
        high = Vector(map(max, zip(*corners, strict=True)))
        return Bounds((low + high) / 2, (high - low).length / 2)

    def animate(self) -> None:
        """Key every moving part on every frame, so the film never depends on playback."""
        for frame in self.shot.keyed_frames:
            for path, tracks in self.shot.controls.items():
                member = self.members[path]
                member.pose(**as_arguments({name: track.at(frame) for name, track in tracks.items()}))
                for part in member.moving:
                    _key_part(part, frame)

    def _stand(self, path: str, things: list[bpy.types.Object], stand: Stand) -> None:
        """Put a whole shape on a holder of its own, so that it can keep moving its parts in its own way."""
        holder = g.empty(f"{path} stands here", stand.at)
        holder.rotation_euler = tuple(math.radians(angle) for angle in stand.turn)
        holder.scale = (stand.size, stand.size, stand.size)
        if stand.on:
            owner, mark = stand.on.rsplit(".", 1)
            holder.parent = self.members[owner].marks[mark]
        for thing in things:
            thing.parent = holder


def _key_part(part: bpy.types.Object, frame: int) -> None:
    turn = "rotation_quaternion" if part.rotation_mode == "QUATERNION" else "rotation_euler"
    for channel in ("location", turn, "scale"):
        part.keyframe_insert(channel, frame=frame)
    shapes = getattr(part.data, "shape_keys", None)
    if shapes:
        _rest, *changes = shapes.key_blocks
        for change in changes:
            change.keyframe_insert("value", frame=frame)
