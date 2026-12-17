"""A conifer, as a silhouette."""

import math
import random

from engine import geometry as g

TIERS = 7


def grown(material: g.Material, size: float, seed: int, dice: random.Random) -> g.Solid:
    """Make one, about as tall as its size, standing on the origin."""
    outline = [(0.0, -0.1), (0.03, -0.1), (0.03, 0.12)]
    for tier in range(TIERS):
        reach, base = 0.26 * (1 - tier / TIERS) ** 0.85 + 0.02, 0.12 + 0.86 * tier / TIERS
        outline += [(reach, base), (reach * 0.42, base + 0.135)]
    pine = g.lathe("Pine", [*outline, (0.0, 1.06)], material, sides=14, bevel=0.015)
    for point in pine.data.vertices:
        x, y, z = point.co
        ragged = 1 + 0.22 * math.sin(5 * math.atan2(y, x) + z * 17 + seed)
        point.co = (x * ragged, y * ragged, z)
    pine.scale = (size, size, size * dice.uniform(0.95, 1.3))
    return pine
