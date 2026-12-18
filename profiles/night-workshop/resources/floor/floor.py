"""A wide round of felt with its top at z = 0."""

from engine import geometry as g
from engine.look import Wardrobe

RADIUS, THICK, EDGE = 6, 0.03, 0.01


class Floor:
    """Nothing about it moves."""

    def __init__(self, look: Wardrobe) -> None:
        middle = g.empty("FloorMiddle")
        profile = ((0, -THICK), (RADIUS, -THICK), (RADIUS, 0), (0, 0))
        top = g.lathe("Floor", profile, look.surface("floor"), middle, bevel=EDGE)
        self.parts, self.marks = {"top": [top]}, {"middle": middle}


def build(look: Wardrobe) -> Floor:
    """Make it."""
    return Floor(look)
