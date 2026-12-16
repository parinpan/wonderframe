"""Pip 2: a small wool creature who wears a viewfinder.

Built like a stop-motion puppet: felt over a skeleton, glass bead eyes, an enamel
hood, and a poncho and scarf that follow a beat behind. About 1 unit tall, faces -Y.
Pose with `apply(rig, pose)`; a pose is {"bone": Move(...)} in Pip's own axes.
"""

import math
from dataclasses import dataclass

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from kit import geometry as g
from kit import materials as m
from kit import palette as c
from kit.motion import drift
from kit.resource import resource

SIDE, DEPTH, UP = (1, 0, 0), (0, 1, 0), (0, 0, 1)
HEAD = np.array([0, 0, 0.685])
EYE_X, EYE_Y, EYE_Z, EYE_R = 0.083, -0.172, 0.695, 0.043

BONES = {
    "root": (None, (0, 0, 0), (0, 0, 0.1)),
    "body": ("root", (0, 0, 0.1), (0, 0, 0.42)),
    "head": ("body", (0, 0, 0.44), (0, 0, 0.95)),
    "handle": ("head", (0, 0.01, 0.955), (0, 0.01, 1.05)),
    "eyes": ("head", (0, EYE_Y, EYE_Z), (0, EYE_Y, EYE_Z + 0.05)),
    "mouth": ("head", (0, -0.19, 0.60), (0, -0.19, 0.63)),
    "smile": ("head", (0, -0.19, 0.60), (0, -0.19, 0.63)),
    "scarf1": ("body", (0.07, -0.12, 0.42), (0.10, -0.17, 0.33)),
    "scarf2": ("scarf1", (0.10, -0.17, 0.33), (0.115, -0.19, 0.24)),
    "scarf3": ("scarf2", (0.115, -0.19, 0.24), (0.12, -0.195, 0.16)),
}
for _side, _x in (("L", 1), ("R", -1)):
    BONES |= {
        f"lid_{_side}": ("head", (_x * EYE_X, EYE_Y, EYE_Z), (_x * EYE_X, EYE_Y, EYE_Z + 0.04)),
        f"brow_{_side}": ("head", (_x * EYE_X, -0.18, 0.775), (_x * EYE_X, -0.18, 0.80)),
        f"arm_{_side}": ("body", (_x * 0.10, -0.01, 0.37), (_x * 0.19, -0.02, 0.28)),
        f"hand_{_side}": (f"arm_{_side}", (_x * 0.19, -0.02, 0.28), (_x * 0.235, -0.04, 0.17)),
        f"foot_{_side}": ("root", (_x * 0.078, 0.02, 0.13), (_x * 0.078, 0.02, 0.02)),
    }


@dataclass
class Move:
    """Turn in degrees about Pip's axes (nod, tilt, look), then shift, then scale."""

    nod: float = 0.0
    tilt: float = 0.0
    look: float = 0.0
    shift: tuple = (0.0, 0.0, 0.0)
    scale: tuple = (1.0, 1.0, 1.0)

    def __add__(self, other):
        return Move(
            self.nod + other.nod, self.tilt + other.tilt, self.look + other.look,
            tuple(a + b for a, b in zip(self.shift, other.shift)),
            tuple(a * b for a, b in zip(self.scale, other.scale)),
        )

    def times(self, weight):
        return Move(
            self.nod * weight, self.tilt * weight, self.look * weight,
            tuple(v * weight for v in self.shift),
            tuple(1 + (v - 1) * weight for v in self.scale),
        )


def _skeleton(name):
    data = bpy.data.armatures.new(name)
    rig = g.link(bpy.data.objects.new(name, data))
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, (parent, head, tail) in BONES.items():
        bone = data.edit_bones.new(bone_name)
        bone.head, bone.tail = head, tail
        bone.parent = data.edit_bones[parent] if parent else None
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
    return rig


def _fix(obj, rig, bone):
    """Attach a rigid part to a bone, keeping it where it was modelled."""
    rest = rig.data.bones[bone]
    obj.parent, obj.parent_type, obj.parent_bone = rig, "BONE", bone
    obj.matrix_parent_inverse = (rest.matrix_local @ Matrix.Translation((0, rest.length, 0))).inverted()
    return obj


def _skin(obj, rig, weights):
    """Bend a soft part along several bones."""
    for bone, values in weights.items():
        group = obj.vertex_groups.new(name=bone)
        for index, value in enumerate(values):
            if value > 1e-3:
                group.add([index], float(value), "REPLACE")
    obj.parent = rig
    obj.modifiers.new("Skeleton", "ARMATURE").object = rig
    return obj


def _strip(name, path, half_widths, depth, material, sides=14, face=(0, 1, 0)):
    """A soft flattened tube as a mesh, so it can be skinned. Returns it and t per vertex."""
    path = np.array(path, float)
    tangents = np.gradient(path, axis=0)
    tangents /= np.linalg.norm(tangents, axis=1, keepdims=True)
    across = np.cross(tangents, np.array(face, float))
    across /= np.linalg.norm(across, axis=1, keepdims=True)
    through = np.cross(across, tangents)
    angles = np.arange(sides) * 2 * np.pi / sides
    reach = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    end = np.minimum(reach, reach[-1] - reach) / max(depth, 1e-6)
    caps = np.sqrt(np.clip(1 - np.clip(1 - end, 0, 1) ** 2, 0.04, 1))
    vertices, along = [], []
    for i, p in enumerate(path):
        for a in angles:
            vertices.append(p + across[i] * math.cos(a) * half_widths[i] * caps[i] + through[i] * math.sin(a) * depth * caps[i])
            along.append(i / (len(path) - 1))
    faces = [(r * sides + k, r * sides + (k + 1) % sides, (r + 1) * sides + (k + 1) % sides, (r + 1) * sides + k) for r in range(len(path) - 1) for k in range(sides)]
    faces += [tuple(range(sides))[::-1], tuple((len(path) - 1) * sides + k for k in range(sides))]
    obj = g.mesh(name, vertices, faces, material)
    g.recalculate_normals(obj)
    return obj, np.array(along)


def _lid(name, x, material):
    """Upper eyelid: part of a shell that rolls down over the bead."""
    columns, rows, shell = 28, 10, EYE_R * 1.17
    vertices, faces = [], []
    for layer, radius in ((0, shell), (1, shell * 0.9)):
        for r in range(rows + 1):
            lift = math.radians(90 * r / rows)
            for k in range(columns):
                a = 2 * math.pi * k / columns
                vertices.append((x + radius * math.cos(lift) * math.cos(a), EYE_Y + radius * math.cos(lift) * math.sin(a), EYE_Z + radius * 1.06 * math.sin(lift)))
    per_layer = (rows + 1) * columns
    for layer in (0, 1):
        for r in range(rows):
            for k in range(columns):
                n = (k + 1) % columns
                quad = [layer * per_layer + v for v in (r * columns + k, r * columns + n, (r + 1) * columns + n, (r + 1) * columns + k)]
                faces.append(quad if layer == 0 else quad[::-1])
    faces += [(k, per_layer + k, per_layer + (k + 1) % columns, (k + 1) % columns) for k in range(columns)]
    obj = g.mesh(name, vertices, faces, material)
    g.recalculate_normals(obj)
    return obj


def _poncho(rig, cloth, trim):
    columns, rows = 120, 26
    profile = np.array([(0.085, 0.455), (0.13, 0.425), (0.165, 0.37), (0.19, 0.30), (0.222, 0.21), (0.25, 0.135)])
    heights = np.linspace(0, 1, rows)
    r_at = np.interp(heights, np.linspace(0, 1, len(profile)), profile[:, 0])
    z_at = np.interp(heights, np.linspace(0, 1, len(profile)), profile[:, 1])
    vertices, t = [], []
    for h, r, z in zip(heights, r_at, z_at):
        for k in range(columns):
            a = 2 * math.pi * k / columns
            fold = h**1.6 * (0.085 * math.sin(7 * a + 0.6) + 0.035 * math.sin(11 * a + 2.0))
            vertices.append((r * (1 + fold) * math.cos(a) * 1.02, r * (1 + fold) * math.sin(a) * 0.88, z + 0.018 * h * math.sin(7 * a + 0.6)))
            t.append(h)
    faces = [(i * columns + k, (i + 1) * columns + k, (i + 1) * columns + (k + 1) % columns, i * columns + (k + 1) % columns) for i in range(rows - 1) for k in range(columns)]
    poncho = g.mesh("PipPoncho", vertices, faces, cloth, subdivide=1)
    g.recalculate_normals(poncho)
    thick = poncho.modifiers.new("Thickness", "SOLIDIFY")
    thick.thickness, thick.offset = 0.014, 1
    t = np.array(t)
    _skin(poncho, rig, {"body": 1 - 0.35 * t, "root": 0.35 * t})
    for ring, radius in ((rows - 2, 0.0075), (rows - 5, 0.004)):
        loop = [np.array(vertices[ring * columns + k]) for k in range(columns)]
        loop = [p * np.array([1.045, 1.045, 1]) for p in loop] + [loop[0] * np.array([1.045, 1.045, 1])]
        braid, _ = _strip(f"PipTrim{ring}", loop, [radius] * len(loop), radius, trim, 8, (0, 0, 1))
        h = heights[ring]
        _skin(braid, rig, {"body": [1 - 0.35 * h] * len(braid.data.vertices), "root": [0.35 * h] * len(braid.data.vertices)})
    return poncho


@resource("character.pip", "character", "2.0.0", "Pip, a wool creature in an enamel viewfinder: expressive lids and brows, bead eyes, trailing scarf.", ["guide", "puppet", "hero"])
def pip(name="Pip", fuzz=1.0):
    """`fuzz` scales fibre density: 1 for close-ups, about 0.3 when Pip is small in frame."""
    rig = _skeleton(name)
    rosy = (tuple((0.85, 0.24, 0.16)), [(-0.145, -0.15, 0.638), (0.145, -0.15, 0.638)], 0.062)
    wool = m.felt(c.OAT, "pip-wool", 46, blush=rosy)
    lid_wool = m.felt(tuple(v * 0.86 for v in c.OAT), "pip-lid", 60)
    brow_wool = m.felt(c.WALNUT, "pip-brow", 80)
    hood, brass, bead = m.enamel(c.VERMILION, "pip-enamel", 0.35), m.brass("pip-brass", 0.28), m.glass_bead()
    cloth = m.felt(c.TEAL, "pip-poncho", 34, skinned=True)
    knit = m.felt(c.MUSTARD, "pip-scarf", 26, skinned=True)
    mitten = m.felt(tuple(v * 0.85 for v in c.OAT), "pip-mitten", 60, skinned=True)
    hide = m.leather(tuple(v * 1.2 for v in c.WALNUT), "pip-boot")

    # Head: wool face, recessed in an enamel hood with a brass bezel.
    face = _fix(g.superellipsoid("PipFace", (0.222, 0.185, 0.212), wool, location=HEAD, power=2.35), rig, "head")
    shell = [(-0.05, -0.155), (0.018, -0.165), (0.046, -0.12), (0.05, 0.08), (0.02, 0.135), (-0.05, 0.14)]
    _fix(g.frame_ring("PipHood", 0.255, 0.125, shell, hood, centre=HEAD), rig, "head")
    _fix(g.superellipsoid("PipHoodBack", (0.272, 0.062, 0.272), hood, location=HEAD + [0, 0.142, 0], power=3.6), rig, "head")
    bezel = [(-0.012, -0.012), (0.012, -0.012), (0.012, 0.012), (-0.012, 0.012)]
    _fix(g.frame_ring("PipBezel", 0.222, 0.105, bezel, brass, centre=HEAD + [0, -0.155, 0]), rig, "head")
    for sx in (-1, 1):
        for sz in (-1, 1):
            rivet = g.superellipsoid("PipRivet", (0.011, 0.007, 0.011), brass, location=HEAD + [sx * 0.223, -0.168, sz * 0.223], power=2, columns=20, rows=10)
            _fix(rivet, rig, "head")

    dial = g.lathe("PipDial", [(0.0, 0), (0.05, 0), (0.05, 0.03), (0.04, 0.036), (0.034, 0.03), (0.0, 0.03)], brass, bevel=0.006)
    dial.data.transform(Matrix.Translation(Vector(HEAD) + Vector((0.302, -0.01, 0.07))) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
    _fix(dial, rig, "head")
    button = g.lathe("PipButton", [(0.0, 0), (0.036, 0), (0.036, 0.014), (0.026, 0.018), (0.026, 0.036), (0.0, 0.040)], brass, bevel=0.006)
    button.data.transform(Matrix.Translation(Vector(HEAD) + Vector((-0.15, 0, 0.298))))
    _fix(button, rig, "head")
    arch = [(0.075 * math.cos(a), 0.01, 0.975 + 0.062 * math.sin(a)) for a in np.linspace(0, math.pi, 13)]
    handle, _ = _strip("PipHandle", arch, [0.009] * 13, 0.009, brass)
    _fix(handle, rig, "handle")

    # Face: beads, lids, brows, nose and a mouth that opens in wonder.
    for side, x in (("L", 1), ("R", -1)):
        eye = g.superellipsoid(f"PipEye{side}", (EYE_R, EYE_R * 0.8, EYE_R * 1.12), bead, location=(x * EYE_X, EYE_Y, EYE_Z), power=2)
        _fix(eye, rig, "eyes")
        _fix(_lid(f"PipLid{side}", x * EYE_X, lid_wool), rig, f"lid_{side}")
        brow = [(x * EYE_X + u * 0.034, -0.181 + 0.006 * abs(u), 0.782 + 0.008 * (1 - u * u)) for u in np.linspace(-1, 1, 9)]
        strip, _ = _strip(f"PipBrow{side}", brow, [0.0095] * 9, 0.008, brow_wool)
        _fix(strip, rig, f"brow_{side}")
    _fix(g.superellipsoid("PipNose", (0.023, 0.019, 0.017), m.felt((0.72, 0.22, 0.13), "pip-nose", 90), location=(0, -0.192, 0.645), power=2.2), rig, "head")
    _fix(g.superellipsoid("PipMouth", (0.021, 0.012, 0.025), m.felt((0.10, 0.02, 0.02), "pip-mouth", 60), location=(0, -0.178, 0.595), power=2.1), rig, "mouth")

    grin = [(0.036 * u, -0.1935 + 0.010 * u * u, 0.588 + 0.015 * u * u) for u in np.linspace(-1, 1, 15)]
    smile, _ = _strip("PipSmile", grin, [0.0062] * 15, 0.006, m.felt((0.16, 0.04, 0.03), "pip-smile", 90))
    _fix(smile, rig, "smile")

    # Body and clothes.
    body = g.superellipsoid("PipBody", (0.125, 0.105, 0.16), cloth, location=(0, 0, 0.29), power=2.3)
    _fix(body, rig, "body")
    poncho = _poncho(rig, cloth, knit)
    wrap = [(0.152 * math.cos(a), 0.135 * math.sin(a), 0.392 + 0.012 * math.sin(2 * a + 1)) for a in np.linspace(0, 2 * math.pi, 49)]
    for offset, size in ((0.0, 0.036), (0.034, 0.028)):
        loop, _ = _strip("PipScarfWrap", [(x * (1 - offset), y * (1 - offset), z + offset) for x, y, z in wrap], [size] * 49, size * 0.85, knit, 14, (0, 0, 1))
        _fix(loop, rig, "body")
    tail_path = np.array([(0.068, -0.135, 0.405), (0.085, -0.168, 0.375), (0.10, -0.178, 0.33), (0.11, -0.195, 0.27), (0.117, -0.205, 0.21), (0.12, -0.208, 0.155)])
    dense = np.stack([np.interp(np.linspace(0, 5, 30), range(6), tail_path[:, k]) for k in range(3)], axis=1)
    tail, t = _strip("PipScarfTail", dense, np.linspace(0.03, 0.046, 30), 0.011, knit)
    _skin(tail, rig, {"scarf1": np.clip(1.4 - 3 * t, 0, 1), "scarf2": np.clip(1 - np.abs(t - 0.52) * 3, 0, 1), "scarf3": np.clip(3 * t - 1.7, 0, 1)})

    for k in range(7):
        x = 0.082 + 0.0125 * k
        tassel, _ = _strip("PipTassel", np.linspace((x, -0.208, 0.168), (x + 0.003 * (k % 3 - 1), -0.212, 0.116), 12), np.linspace(0.0045, 0.006, 12), 0.005, knit, 10)
        _fix(tassel, rig, "scarf3")

    for side, x in (("L", 1), ("R", -1)):
        u = np.linspace(0, 1, 20)[:, None]
        start, elbow, wrist = np.array([x * 0.095, -0.01, 0.375]), np.array([x * 0.205, -0.02, 0.30]), np.array([x * 0.232, -0.04, 0.185])
        arm, t = _strip(f"PipArm{side}", (1 - u) ** 2 * start + 2 * u * (1 - u) * elbow + u * u * wrist, np.linspace(0.044, 0.038, 20), 0.038, cloth)
        lower = np.clip((t - 0.35) / 0.35, 0, 1)
        _skin(arm, rig, {f"arm_{side}": 1 - lower, f"hand_{side}": lower})
        cuff = g.superellipsoid(f"PipCuff{side}", (0.046, 0.045, 0.019), knit, location=wrist + [x * 0.002, -0.001, -0.006], power=2.8)
        _fix(cuff, rig, f"hand_{side}")
        palm = g.superellipsoid(f"PipPalm{side}", (0.036, 0.03, 0.046), mitten, location=wrist + [x * 0.008, -0.008, -0.052], power=2.3)
        thumb = g.superellipsoid(f"PipThumb{side}", (0.014, 0.015, 0.026), mitten, location=wrist + [-x * 0.022, -0.02, -0.042], power=2.2)
        for part in (palm, thumb):
            _fix(part, rig, f"hand_{side}")
        boot = g.superellipsoid(f"PipBoot{side}", (0.056, 0.085, 0.05), hide, location=(x * 0.078, -0.018, 0.052), power=2.6)
        sole = g.superellipsoid(f"PipSole{side}", (0.061, 0.091, 0.013), m.leather((0.03, 0.02, 0.015), "pip-sole"), location=(x * 0.078, -0.018, 0.012), power=4)
        shaft = g.lathe(f"PipShaft{side}", [(0.046, 0.06), (0.048, 0.10), (0.053, 0.15), (0.040, 0.155)], hide, bevel=0.006)
        shaft.data.transform(Matrix.Translation((x * 0.078, 0.02, 0)))
        for part in (boot, sole, shaft):
            _fix(part, rig, f"foot_{side}")

    if fuzz > 0:
        down = m.fibre(tuple(min(1, v * 1.02) for v in c.OAT), tuple(min(1, v * 1.25) for v in c.OAT), "pip-down")
        coverage = face.vertex_groups.new(name="down")
        for vertex in face.data.vertices:
            near_eye = min(math.dist(vertex.co, (x * EYE_X, EYE_Y, EYE_Z)) for x in (-1, 1))
            near_mouth = math.dist(vertex.co, (0, -0.18, 0.595))
            coverage.add([vertex.index], 1.0 if near_eye > EYE_R * 1.15 and near_mouth > 0.036 else 0.0, "REPLACE")
        g.fuzz(face, down, 0.013, int(2600 * fuzz), 26, 3, "down", rough=0.006, thickness=0.11)
        weave = m.fibre(tuple(v * 1.2 for v in c.TEAL), tuple(min(1, v * 2.0 + 0.02) for v in c.TEAL), "pip-nap")
        g.fuzz(poncho, weave, 0.009, int(2200 * fuzz), 18, 4, rough=0.006, thickness=0.09)
    return rig


@resource("performance.alive", "performance", "1.0.0", "The layer under every Pip pose: breath, sway and a scarf that answers the wind.", ["idle", "character"])
def alive(frame, wind=1.0, seed=0.0):
    breath = math.sin(frame * 2 * math.pi / 78)
    return {
        "body": Move(tilt=0.7 * drift(frame, 70, seed), scale=(1 + 0.006 * breath, 1 + 0.008 * breath, 1 + 0.010 * breath)),
        "head": Move(tilt=0.9 * drift(frame, 55, seed + 3), look=0.9 * drift(frame, 80, seed + 5), nod=0.5 * breath),
        "arm_L": Move(tilt=-2.0 - 1.2 * breath), "arm_R": Move(tilt=2.0 + 1.2 * breath),
        **{f"scarf{k}": Move(tilt=wind * 5 * drift(frame - 5 * k, 22, seed + 8), nod=wind * (2.5 + 3 * drift(frame - 5 * k, 26, seed + 9))) for k in (1, 2, 3)},
    }


def blend(*layers):
    """Add poses together, bone by bone."""
    total = {}
    for layer in layers:
        for bone, move in layer.items():
            total[bone] = total[bone] + move if bone in total else move
    return total


def scaled(pose, weight):
    return {bone: move.times(weight) for bone, move in pose.items()}


# Lids rest half hidden behind the brow line; these are their two ends of travel.
LID_OPEN, LID_SHUT = -62.0, 38.0


def apply(rig, pose, frame=None):
    """Set a pose. With `frame`, also key it."""
    for bone in rig.pose.bones:
        move = pose.get(bone.name, Move())
        if bone.name.startswith("lid_"):
            # Here `nod` means closedness: 0 wide open, 1 shut.
            move = Move(nod=-(LID_OPEN + (LID_SHUT - LID_OPEN) * move.nod), tilt=move.tilt)
        if bone.name == "mouth" and bone.name not in pose:
            move = Move(scale=(0.02, 0.02, 0.02))
        if bone.name == "smile" and pose.get("mouth", Move(scale=(0, 0, 0))).scale[0] > 0.1:
            move = Move(scale=(0.02, 0.02, 0.02))
        rest = bone.bone.matrix_local.to_quaternion()
        turn = Quaternion(UP, math.radians(move.look)) @ Quaternion(DEPTH, math.radians(move.tilt)) @ Quaternion(SIDE, math.radians(-move.nod))
        bone.rotation_quaternion = rest.inverted() @ turn @ rest
        bone.location = rest.inverted() @ Vector(move.shift)
        bone.scale = (move.scale[0], move.scale[2], move.scale[1])
        if frame is not None:
            for channel in ("rotation_quaternion", "location", "scale"):
                bone.keyframe_insert(channel, frame=frame)
