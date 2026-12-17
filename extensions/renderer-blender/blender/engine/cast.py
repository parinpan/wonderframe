"""Everyone on a stage, the set included: built, put where they stand, posed and measured by name."""

import math
from dataclasses import dataclass

import bpy
from mathutils import Vector

from . import geometry as g
from .look import Look
from .resources import Built, Moving, Resource, as_arguments
from .shot import Shot, Stand

SOLIDS = ("MESH", "CURVE")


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
        self.holders: dict[str, bpy.types.Object] = {}
        loose: dict[str, list[bpy.types.Object]] = {}
        for path, piece in shot.cast.items():
            before = set(bpy.data.objects)
            self.members[path] = resources[piece.id].build(look, piece.options, piece.surfaces).built
            loose[path] = [thing for thing in bpy.data.objects if thing not in before and thing.parent is None]
        for path, piece in shot.cast.items():
            if piece.stand:
                self.holders[path] = self._stand(path, loose[path], piece.stand)
        for light, place in look.aimed:
            _aim(light, place)
        bpy.context.view_layer.update()

    def parts(self, target: str) -> list[bpy.types.Object]:
        """Return the objects that a part such as `lock.pins` stands for, with everything that hangs on its empties."""
        path, part = target.rsplit(".", 1)
        told = self.members[path].parts[part]
        return list(dict.fromkeys(solid for thing in told for solid in _solids_of(thing)))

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

    def place(self, target: str, seen_from: str | None) -> Vector:
        """Find the middle of a part on the current frame: in the world, or from where a member was put."""
        centre = self.bounds(target).centre
        holder = self.holders.get(seen_from) if seen_from else None
        return holder.matrix_world.inverted() @ centre if holder else centre

    def animate(self) -> None:
        """Key every moving part on every frame, so the film never depends on playback."""
        for frame in self.shot.keyed_frames:
            for path, tracks in self.shot.controls.items():
                member = self.members[path]
                member.pose(**as_arguments({name: track.at(frame) for name, track in tracks.items()}))
                for part in member.moving:
                    _key_part(part, frame)

    def _stand(self, path: str, things: list[bpy.types.Object], stand: Stand) -> bpy.types.Object:
        """Put a whole shape on a holder of its own, so that it can keep moving its parts in its own way."""
        holder = g.empty(f"{path} stands here", stand.at)
        holder.rotation_euler = tuple(math.radians(angle) for angle in stand.turn)
        holder.scale = (stand.size, stand.size, stand.size)
        if stand.on:
            owner, mark = stand.on.rsplit(".", 1)
            holder.parent = self.members[owner].marks[mark]
        for thing in things:
            thing.parent = holder
        return holder


def _solids_of(thing: bpy.types.Object) -> list[bpy.types.Object]:
    if thing.type != "EMPTY":
        return [thing]
    return [each for each in thing.children_recursive if each.type in SOLIDS]


def _aim(light: bpy.types.Object, place: bpy.types.Object) -> None:
    """Let a light reach only what stands in a place, and only that cast shadows in it."""
    reached = bpy.data.collections.new(f"{light.name} reaches")
    for solid in _solids_of(place):
        reached.objects.link(solid)
    light.light_linking.receiver_collection = reached
    light.light_linking.blocker_collection = reached


def _key_part(part: Moving, frame: int) -> None:
    turn = "rotation_quaternion" if part.rotation_mode == "QUATERNION" else "rotation_euler"
    for channel in ("location", turn, "scale"):
        part.keyframe_insert(channel, frame=frame)
    data = getattr(part, "data", None)  # a joint has none
    if isinstance(data, bpy.types.Light):
        data.keyframe_insert("energy", frame=frame)
    shapes = getattr(data, "shape_keys", None)
    if shapes:
        _rest, *changes = shapes.key_blocks
        for change in changes:
            change.keyframe_insert("value", frame=frame)
