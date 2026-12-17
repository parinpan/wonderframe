"""Joints: bones that carry rigid parts and bend soft ones."""

import math
from collections.abc import Sequence
from dataclasses import dataclass

import bpy
from mathutils import Matrix, Quaternion, Vector

from . import geometry as g
from .values import Technical

UP, DEPTH, SIDE = (0, 0, 1), (0, 1, 0), (1, 0, 0)


@dataclass(frozen=True)
class Bone:
    """Where a joint is, where its bone ends, and what it hangs from."""

    parent: str | None
    start: g.Point
    end: g.Point


@dataclass(frozen=True)
class Bend:
    """How a joint leaves its rest, in the whole figure's own axes: turned in degrees, then shifted, then sized."""

    nod: float = 0  # about X, so that a figure that faces -Y looks up
    tilt: float = 0  # about Y
    look: float = 0  # about Z
    shift: tuple[float, float, float] = (0, 0, 0)
    scale: tuple[float, float, float] = (1, 1, 1)  # across, deep and along the bone


class Skeleton:
    """A figure's joints. `moving` is for `Built`."""

    def __init__(self, name: str, bones: dict[str, Bone]) -> None:
        data = bpy.data.armatures.new(name)
        self.rig = g.link(bpy.data.objects.new(name, data))
        # Blender adds bones only while one is being edited.
        bpy.context.view_layer.objects.active = self.rig
        bpy.ops.object.mode_set(mode="EDIT")
        for bone_name, told in bones.items():
            bone = data.edit_bones.new(bone_name)
            bone.head, bone.tail = told.start, told.end
            bone.parent = data.edit_bones[told.parent] if told.parent else None
        bpy.ops.object.mode_set(mode="OBJECT")
        for joint in self.moving:
            joint.rotation_mode = "QUATERNION"

    @property
    def moving(self) -> list[bpy.types.PoseBone]:
        """Every joint."""
        return list(self.rig.pose.bones)

    def carry(self, part: g.Solid, bone: str) -> g.Solid:
        """Fix a rigid part to a bone, where it was modelled."""
        rest = self.rig.data.bones[bone]
        part.parent, part.parent_type, part.parent_bone = self.rig, "BONE", bone
        # Blender measures from the far end of a bone.
        part.matrix_parent_inverse = (rest.matrix_local @ Matrix.Translation((0, rest.length, 0))).inverted()
        return part

    def bend(self, part: g.Solid, weights: dict[str, Sequence[float]]) -> g.Solid:
        """Bend a soft part along several bones, with a share of each for every point."""
        for bone, shares in weights.items():
            group = part.vertex_groups.new(name=bone)
            for index, share in enumerate(shares):
                if share > Technical.NO_SHARE:
                    group.add([index], float(share), "REPLACE")
        part.parent = self.rig
        part.modifiers.new("Skeleton", "ARMATURE").object = self.rig
        return part

    def pose(self, bone: str, bend: Bend) -> None:
        """Move one joint."""
        joint = self.rig.pose.bones[bone]
        rest = joint.bone.matrix_local.to_quaternion()
        turns = ((UP, bend.look), (DEPTH, bend.tilt), (SIDE, -bend.nod))
        look, tilt, nod = (Quaternion(axis, math.radians(angle)) for axis, angle in turns)
        joint.rotation_quaternion = rest.inverted() @ look @ tilt @ nod @ rest
        joint.location = rest.inverted() @ Vector(bend.shift)
        # A bone runs along its own Y.
        across, deep, along = bend.scale
        joint.scale = (across, along, deep)
