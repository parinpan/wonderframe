"""Whether joints bend the way they say, and fur grows where it is told to."""

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.fibres import Growth, grow
from engine.skeleton import Bend, Bone, Skeleton
from trial import glow, near

GROWTH = Growth(
    length=0.1, count=400, children=1, thickness=0.01, taper=0.5, uneven=0, wander=0, rough=0, clump=0, seed=3
)


def _corners(solid: g.Solid) -> list[Vector]:
    seen = solid.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [seen.matrix_world @ Vector(corner) for corner in seen.bound_box]


def _span(solid: g.Solid) -> Vector:
    ways = list(zip(*_corners(solid), strict=True))
    return Vector([max(way) - min(way) for way in ways])


def _middle(solid: g.Solid) -> Vector:
    return sum(_corners(solid), Vector()) / 8


def _figure() -> tuple[Skeleton, g.Solid]:
    bones = Skeleton("Figure", {"root": Bone(None, (0, 0, 0), (0, 0, 1)), "head": Bone("root", (0, 0, 1), (0, 0, 2))})
    nose = g.rounded_box("Nose", (-0.1, -1.1, 0.9), (0.1, -0.9, 1.1), 0.01, glow(0))
    return bones, bones.carry(nose, "head")


def _moved(bend: Bend) -> Vector:
    bones, nose = _figure()
    bones.pose("head", bend)
    return _middle(nose)


def check_a_part_stays_where_it_was_modelled() -> None:
    near((_moved(Bend()) - Vector((0, -1, 1))).length, 0, 1e-5)


def check_a_head_that_faces_front_nods_up_and_looks_to_its_left() -> None:
    assert _moved(Bend(nod=30)).z > 1.4
    assert _moved(Bend(look=30)).x > 0.4
    near((_moved(Bend(tilt=30)) - Vector((0, -1, 1))).length, 0, 1e-5)
    near((_moved(Bend(shift=(0.1, 0.2, 0.3))) - Vector((0.1, -0.8, 1.3))).length, 0, 1e-5)


def check_a_joint_swells_across_deep_and_along() -> None:
    bones, nose = _figure()
    before = _span(nose)
    bones.pose("head", Bend(scale=(2, 3, 4)))
    after = _span(nose)
    for way, times in enumerate((2, 3, 4)):
        near(after[way] / before[way], times, 1e-4)


def check_a_soft_part_bends_by_the_share_of_each_point() -> None:
    bones, _ = _figure()
    strip = g.mesh("Strip", [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], [(0, 1, 2, 3)], glow(0))
    bones.bend(strip, {"root": [1, 1, 0.5, 0], "head": [0, 0, 0.5, 1]})
    bones.pose("head", Bend(shift=(0, 0, 1)))
    points = strip.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices
    for point, height in zip(points, (1, 1, 1.5, 2), strict=True):
        near((strip.matrix_world @ point.co).z, height, 1e-4)


def check_fur_grows_only_where_there_is_some() -> None:
    points = [(x, y, 0) for y in (0, 1) for x in range(5)]
    ground = g.mesh("Ground", points, [(x, x + 1, x + 6, x + 5) for x in range(4)], glow(0))
    half = ground.vertex_groups.new(name="half")
    half.add([x + row for row in (0, 5) for x in (0, 1, 2)], 1, "REPLACE")
    grow(ground, glow(0), GROWTH, "half")
    hairs = ground.evaluated_get(bpy.context.evaluated_depsgraph_get()).particle_systems[0].particles
    roots = [hair.location.x for hair in hairs]
    assert len(roots) == GROWTH.count
    assert max(roots) <= 3
    assert sum(root < 2 for root in roots) > 0.7 * len(roots)
