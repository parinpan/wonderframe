"""Whether Pip is as big as when his pictures were matched with the first ones, and shuts his eyes and no more."""

import json
from pathlib import Path

import bpy
from assets.night_workshop.pip import pip
from mathutils import Vector

from trial import near, wardrobe

DEFINITION = json.loads((Path(pip.__file__).parent / "resource.json").read_text())
CONTROLS = DEFINITION["controls"]

# From the left of the picture to the right, from front to back, and from the ground up.
MEASURES = {
    "whole": ((-0.305, 0.337), (-0.254, 0.239), (-0.001, 1.046)),
    "boots": ((-0.139, 0.139), (-0.109, 0.073), (-0.001, 0.155)),
    "body": ((-0.125, 0.125), (-0.105, 0.105), (0.130, 0.450)),
    "face": ((-0.222, 0.222), (-0.185, 0.185), (0.473, 0.897)),
    "eyes": ((-0.126, 0.126), (-0.206, -0.138), (0.647, 0.743)),
    "mouth": ((-0.037, 0.037), (-0.199, -0.181), (0.582, 0.604)),
}


def _made() -> pip.Pip:
    roles = DEFINITION["surfaces"].items()
    gives = {role: frozenset(told["gives"]) if isinstance(told, dict) else frozenset() for role, told in roles}
    return pip.build(wardrobe(gives, DEFINITION.get("lamps", {})), coat="light")


def _pose(puppet: pip.Pip, **told: float) -> None:
    rest = {name: its["positions"][its["rest"]] if "rest" in its else 0 for name, its in CONTROLS.items()}
    puppet.pose(**{name.replace("-", "_"): value for name, value in rest.items()} | told)
    bpy.context.view_layer.update()


def _ways(puppet: pip.Pip, part: str) -> list[tuple[float, float]]:
    graph = bpy.context.evaluated_depsgraph_get()
    seen = [solid.evaluated_get(graph) for solid in puppet.parts[part]]
    corners = [solid.matrix_world @ Vector(corner) for solid in seen for corner in solid.bound_box]
    return [(min(way), max(way)) for way in zip(*corners, strict=True)]


def check_he_has_his_proportions() -> None:
    puppet = _made()
    _pose(puppet, smile_size=1)
    for part, measures in MEASURES.items():
        for found, told in zip(_ways(puppet, part), measures, strict=True):
            near(found[0], told[0], 0.002)
            near(found[1], told[1], 0.002)


def _lid(puppet: pip.Pip, shut: float) -> Vector:
    _pose(puppet, lid_l_shut=shut)
    return puppet.bones.rig.pose.bones["lid-l"].matrix.to_quaternion()


def check_a_lid_shuts_and_two_blinks_at_once_do_not_roll_it_further() -> None:
    puppet = _made()
    still, half, shut, tight, twice = (_lid(puppet, share) for share in (0, 0.5, 1, 1.1, 2))
    near(still.rotation_difference(shut).angle, 1.745, 0.001)
    near(still.rotation_difference(half).angle, 0.873, 0.001)
    assert shut.rotation_difference(tight).angle > 0.1
    near(tight.rotation_difference(twice).angle, 0, 1e-3)


def check_he_shows_either_his_smile_or_his_open_mouth() -> None:
    puppet = _made()
    bones = puppet.bones.rig.pose.bones
    _pose(puppet, smile_size=1)
    near(bones["smile"].scale.x, 1, 1e-5)
    assert bones["mouth"].scale.x < 0.05
    _pose(puppet, smile_size=1, mouth_width=0.8, mouth_height=0.5)
    near(bones["mouth"].scale.x, 0.8, 1e-5)
    assert bones["smile"].scale.x < 0.05
