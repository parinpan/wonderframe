"""Somewhere to put things."""

from engine import geometry as g
from engine.look import Wardrobe


class Table:
    """A slab whose top is at height 0."""

    def __init__(self, look: Wardrobe) -> None:
        self.parts = {"top": [g.rounded_box("top", (-2, -2, -0.2), (2, 2, 0), 0.02, look.surface("timber"))]}


def build(look: Wardrobe) -> Table:
    """Make the table."""
    return Table(look)
