"""A weathered field stone. Every seed is a different one."""

import random

from mathutils import Vector, noise

from engine import geometry as g
from engine.look import Wardrobe

SHAPES = {"a": 3, "b": 4, "c": 5, "d": 6, "e": 7}


class Stone:
    """Centred on the origin, and turned as it came to rest."""

    def __init__(self, look: Wardrobe, seed: int) -> None:
        self.parts = {"whole": [rolled(look, seed, random.Random(seed))]}


def rolled(look: Wardrobe, seed: int, dice: random.Random) -> g.Solid:
    """Make one, and let it lie as the dice say."""
    stone = g.superellipsoid("Stone", (1.2, 0.9, 0.62), look.surface("stone"), power=2.7, columns=56, rows=28)
    for point in stone.data.vertices:
        spot = point.co * 1.1 + Vector((seed * 3.1, 0, 0))
        point.co += point.co.normalized() * (0.28 * noise.noise(spot) + 0.07 * noise.noise(spot * 3.2))
    stone.rotation_euler = (dice.uniform(-0.2, 0.2), dice.uniform(-0.2, 0.2), dice.uniform(0, 6))
    return stone


def build(look: Wardrobe, shape: str) -> Stone:
    """Make it."""
    return Stone(look, SHAPES[shape])
