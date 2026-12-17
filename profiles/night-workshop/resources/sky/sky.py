"""A dome of stars. It lights nothing, and casts no shadow."""

import math
import random
from dataclasses import dataclass

from mathutils import Vector

from engine import geometry as g
from engine.look import Wardrobe

UP = Vector((0, 0, 1))
STAR_SIDES = 8


@dataclass(frozen=True)
class Kind:
    """How large a dome is, what it is made of, and its stars."""

    role: str
    radius: float
    stars: int
    seed: int
    lowest: float  # star, as a share of the radius above the ground


KINDS = {
    "land": Kind("night-sky", radius=400, stars=900, seed=7, lowest=0.06),
    "space": Kind("deep-sky", radius=5000, stars=2600, seed=11, lowest=-0.95),
}


class Sky:
    """Centred on the origin. Nothing about it moves."""

    def __init__(self, look: Wardrobe, kind: Kind) -> None:
        radii = (kind.radius,) * 3
        dome = g.superellipsoid("Sky", radii, look.surface(kind.role), power=2, columns=96, rows=48)
        dome.visible_diffuse = dome.visible_shadow = False
        stars = g.mesh("Stars", *_scattered(kind), look.surface("stars"))
        stars.visible_shadow = stars.visible_diffuse = stars.visible_glossy = False
        self.parts = {"dome": [dome, stars]}


def _scattered(kind: Kind) -> tuple[list[Vector], list[range]]:
    """Make each star a tiny flat disc that faces the middle. Few are large."""
    dice, points = random.Random(kind.seed), []
    for _ in range(kind.stars):
        high, around = dice.uniform(kind.lowest, 0.95), dice.uniform(0, 2 * math.pi)
        out = math.sqrt(1 - high * high)
        centre = Vector((out * math.cos(around), out * math.sin(around), high)) * kind.radius * 0.97
        size = kind.radius * 0.00055 * (0.5 + 2.2 * dice.random() ** 5)
        side = centre.cross(UP).normalized()
        over = centre.cross(side).normalized()
        turns = (k * 2 * math.pi / STAR_SIDES for k in range(STAR_SIDES))
        points += [centre + side * size * math.cos(turn) + over * size * math.sin(turn) for turn in turns]
    return points, [range(first, first + STAR_SIDES) for first in range(0, len(points), STAR_SIDES)]


def build(look: Wardrobe, over: str) -> Sky:
    """Make it."""
    return Sky(look, KINDS[over])
