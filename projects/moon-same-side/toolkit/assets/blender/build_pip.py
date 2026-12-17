"""Pip, the provisional guide: a walking viewfinder. One skinned mesh, four clips.

Pip is about one unit tall, stands on z = 0 and faces Blender -Y (glTF +Z).
Clips are functions of time, so poses are easy to read, edit and reuse.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np
import wonderframe as wf
from mathutils import Quaternion, Vector

FPS = 30
KEY_EVERY = 2
UP, SIDE, FACING = (0, 0, 1), (1, 0, 0), (0, 1, 0)

# name: (parent, head, tail)
BONES = {
    "root": (None, (0, 0, 0), (0, 0, 0.12)),
    "body": ("root", (0, 0, 0.2), (0, 0, 0.42)),
    "head": ("body", (0, 0, 0.42), (0, 0, 0.98)),
    "eyes": ("head", (0, -0.07, 0.74), (0, -0.07, 0.84)),
    "arm_L": ("body", (0.13, 0, 0.36), (0.23, 0, 0.25)),
    "hand_L": ("arm_L", (0.23, 0, 0.25), (0.28, 0, 0.12)),
    "arm_R": ("body", (-0.13, 0, 0.36), (-0.23, 0, 0.25)),
    "hand_R": ("arm_R", (-0.23, 0, 0.25), (-0.28, 0, 0.12)),
    "leg_L": ("root", (0.075, 0, 0.22), (0.075, 0, 0.03)),
    "leg_R": ("root", (-0.075, 0, 0.22), (-0.075, 0, 0.03)),
}


class Parts:
    """Collects separately shaped pieces, then joins them into one skinned mesh."""

    def __init__(self):
        self.objects = []

    def add(self, vertices, faces, slot, weights):
        obj = wf.mesh_object(f"part{len(self.objects)}", vertices, faces, slot)
        for bone, values in weights.items():
            group = obj.vertex_groups.new(name=bone)
            for index, value in enumerate(np.broadcast_to(values, len(vertices))):
                if value > 0:
                    group.add([index], float(value), "REPLACE")
        self.objects.append(obj)

    def ellipsoid(self, centre, radii, slot, bone, power=2.0):
        """`power` above 2 squares the shape off."""
        lons, lats, faces = wf.globe_grid(32, 16)
        unit = wf.lonlat_to_unit(lons, lats)
        if power != 2.0:
            unit /= (np.abs(unit) ** power).sum(axis=1, keepdims=True) ** (1 / power)
        self.add(unit * np.array(radii) + np.array(centre), faces, slot, {bone: 1.0})

    def tube(self, path, outward, widths, slot, weights, closed):
        """Sweep a soft-cornered section along a path. `widths` is (outward, depth)."""
        sides = 16
        angles = np.arange(sides) * 2 * np.pi / sides
        section = np.stack([np.cos(angles), np.sin(angles)], axis=1)
        section /= ((np.abs(section) ** 3).sum(axis=1, keepdims=True)) ** (1 / 3)
        rings = [
            p + section[:, :1] * n * widths[0] + section[:, 1:] * np.array(FACING) * widths[1]
            for p, n in zip(path, outward)
        ]
        faces = []
        for ring in range(len(path) if closed else len(path) - 1):
            following = (ring + 1) % len(path)
            for side in range(sides):
                nxt = (side + 1) % sides
                faces.append((ring * sides + side, ring * sides + nxt, following * sides + nxt, following * sides + side))
        self.add(np.concatenate(rings), faces, slot, {b: np.repeat(w, sides) for b, w in weights.items()})

    def join(self, name):
        bpy.ops.object.select_all(action="DESELECT")
        for obj in self.objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = self.objects[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = joined.data.name = name
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        return joined


def rounded_square(half, radius, per_corner=10):
    points, normals = [], []
    for corner in range(4):
        base = math.radians(90 * corner)
        centre = Vector((half - radius, 0, half - radius))
        centre.rotate(Quaternion(FACING, -base))
        for step in range(per_corner + 1):
            angle = base + math.radians(90 * step / per_corner)
            normal = np.array([math.cos(angle), 0, math.sin(angle)])
            points.append(np.array(centre) + normal * radius)
            normals.append(normal)
    return points, normals


def build_mesh():
    parts = Parts()
    head = np.array([0, 0, 0.74])

    points, normals = rounded_square(0.245, 0.11)
    parts.tube([p + head for p in points], normals, (0.062, 0.115), "shell", {"head": np.ones(len(points))}, closed=True)
    parts.ellipsoid(head + [0, 0.01, 0], (0.225, 0.075, 0.225), "screen", "head", power=6)
    for side in (-1, 1):
        parts.ellipsoid(head + [side * 0.082, -0.07, 0.01], (0.032, 0.016, 0.052), "eye", "eyes")
        parts.ellipsoid((side * 0.075, -0.025, 0.035), (0.062, 0.09, 0.036), "brass", f"leg_{'L' if side > 0 else 'R'}")
    parts.ellipsoid(head + [0.13, 0, 0.318], (0.062, 0.05, 0.034), "brass", "head", power=4)
    parts.ellipsoid((0, 0, 0.32), (0.135, 0.105, 0.145), "limb", "body", power=2.6)

    for side, label in ((1, "L"), (-1, "R")):
        t = np.linspace(0, 1, 13)
        start, elbow, end = np.array([0.1, 0, 0.37]), np.array([0.235, 0, 0.27]), np.array([0.28, 0, 0.12])
        arm = [(1 - u) ** 2 * start + 2 * u * (1 - u) * elbow + u * u * end for u in t]
        tangents = np.gradient(np.array(arm), axis=0)
        outward = np.stack([-tangents[:, 2], 0 * t, tangents[:, 0]], axis=1)
        outward /= np.linalg.norm(outward, axis=1, keepdims=True)
        mirror = np.array([side, 1, 1])
        lower = np.clip((t - 0.35) / 0.3, 0, 1)
        parts.tube([p * mirror for p in arm], outward * mirror, (0.027, 0.027), "limb",
                   {f"arm_{label}": 1 - lower, f"hand_{label}": lower}, closed=False)
        parts.ellipsoid(end * mirror, (0.042, 0.042, 0.046), "brass", f"hand_{label}")
        leg = [np.array([side * 0.075, 0, z]) for z in (0.26, 0.15, 0.04)]
        parts.tube(leg, [np.array(SIDE)] * 3, (0.032, 0.032), "limb", {f"leg_{label}": np.ones(3)}, closed=False)
    return parts.join("PipBody")


def build_armature():
    data = bpy.data.armatures.new("Pip")
    armature = bpy.data.objects.new("Pip", data)
    bpy.context.scene.collection.objects.link(armature)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        bone.parent = data.edit_bones[parent] if parent else None
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in armature.pose.bones:
        bone.rotation_mode = "QUATERNION"
    return armature


def smooth(t, start, end):
    u = min(max((t - start) / (end - start), 0), 1)
    return u * u * (3 - 2 * u)


def blink(t, at):
    return 1 - 0.92 * max(0, 1 - abs(t - at) / 0.1)


# A pose maps bone -> {"turn": [(axis, degrees)], "shift": (x, y, z), "tall": scale}.
# Axes and shifts are in Pip's own space, so "turn around SIDE" reads as a nod.

def idle(t):
    sway = math.sin(2 * math.pi * t / 4)
    breath = math.sin(2 * math.pi * t / 2)
    return {
        "body": {"shift": (0, 0, 0.006 * breath), "turn": [(FACING, 1.2 * sway)]},
        "head": {"turn": [(FACING, -2.2 * sway), (UP, 3 * sway)]},
        "eyes": {"tall": blink(t, 2.7)},
        "arm_L": {"turn": [(FACING, 3 * breath)]},
        "arm_R": {"turn": [(FACING, -3 * breath)]},
    }


def look(t):
    lift = smooth(t, 0.1, 0.8)
    return {
        "body": {"turn": [(SIDE, -5 * lift)]},
        "head": {"turn": [(SIDE, -17 * lift), (FACING, 5 * lift)]},
        "eyes": {"shift": (0.018 * lift, 0, 0.04 * smooth(t, 0, 0.35)), "tall": blink(t, 0.12)},
    }


def point(t):
    pose = look(1.2)
    lift = smooth(t, 0.05, 0.7)
    pose["arm_L"] = {"turn": [(FACING, -90 * lift)]}
    pose["hand_L"] = {"turn": [(FACING, -4 * lift - 10 * math.sin(math.pi * smooth(t, 0.2, 1.0)))]}
    pose["arm_R"] = {"turn": [(FACING, 6 * lift)]}
    return pose


def wave(t):
    swing = math.sin(2 * math.pi * t)
    return {
        "body": {"turn": [(FACING, 2 * swing)]},
        "head": {"turn": [(FACING, 6 + 2 * swing)]},
        "eyes": {"tall": blink(t, 1.5)},
        "arm_L": {"turn": [(FACING, -98)]},
        "hand_L": {"turn": [(FACING, -28 + 24 * swing)]},
    }


CLIPS = {"idle": idle, "look": look, "point": point, "wave": wave}


def apply_pose(armature, pose, frame):
    for bone in armature.pose.bones:
        spec = pose.get(bone.name, {})
        rest = bone.bone.matrix_local.to_quaternion()
        turn = Quaternion()
        for axis, degrees in spec.get("turn", []):
            turn = Quaternion(axis, math.radians(degrees)) @ turn
        bone.rotation_quaternion = rest.inverted() @ turn @ rest
        bone.location = rest.inverted() @ Vector(spec.get("shift", (0, 0, 0)))
        bone.scale = (1, spec.get("tall", 1), 1)  # a bone's own length is its Y axis
        for channel in ("rotation_quaternion", "location", "scale"):
            bone.keyframe_insert(channel, frame=frame)


def build_clips(armature, manifest):
    armature.animation_data_create()
    for name, pose_at in CLIPS.items():
        action = bpy.data.actions.new(name)
        armature.animation_data.action = action
        last = round(manifest["clips"][name]["seconds"] * FPS)
        for frame in range(0, last + 1, KEY_EVERY):
            apply_pose(armature, pose_at(frame / FPS), frame)
        slot = armature.animation_data.action_slot
        armature.animation_data.action = None
        track = armature.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, action)
        strip.action_slot = slot
        track.mute = True
    apply_pose_rest(armature)


def apply_pose_rest(armature):
    for bone in armature.pose.bones:
        bone.matrix_basis.identity()


def build():
    manifest = wf.start("pip")
    bpy.context.scene.render.fps = FPS
    body = build_mesh()
    armature = build_armature()
    body.parent = armature
    body.modifiers.new("Skeleton", "ARMATURE").object = armature
    build_clips(armature, manifest)
    wf.export(manifest, animated=True)


wf.fail_loudly(build)
