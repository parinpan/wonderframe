"""Somewhere to put things that says nothing about where it is."""

from engine import geometry as g
from engine.look import Wardrobe

HALF_WIDTH, HALF_DEPTH, THICKNESS = 3.0, 1.5, 0.12
WALL_Y, WALL_REACH = 3.4, 8.0


class Table:
    """The top is z = 0 and centred on the origin."""

    def __init__(self, look: Wardrobe) -> None:
        low, high = (-HALF_WIDTH, -HALF_DEPTH, -THICKNESS), (HALF_WIDTH, HALF_DEPTH, 0)
        top = g.rounded_box("TableTop", low, high, 0.02, look.surface("table"))
        corners = [(x, WALL_Y, z) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        stretched = [(x * WALL_REACH, y, z * WALL_REACH) for x, y, z in corners]
        wall = g.mesh("Wall", stretched, [(0, 1, 2, 3)], look.surface("wall"))
        self.parts = {"top": [top], "wall": [wall]}
        self.marks = {"top": g.empty("TableMiddle")}


def build(look: Wardrobe) -> Table:
    """Make the table. There is nothing to choose."""
    return Table(look)
