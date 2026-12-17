"""Somewhere to put things."""

from engine import geometry as g
from engine.contract import Contract, resource
from engine.look import Look


@resource(
    Contract(id="set.table", version="1.0.0", summary="A bare table.", tags=("invented",), slots={"top": "timber"})
)
class Table:
    """A slab whose top is at height 0."""

    def __init__(self, look: Look) -> None:
        top = g.rounded_box("top", (-2, -2, -0.2), (2, 2, 0), 0.02, look.surface("timber"))
        self.anchors = {"top": [top]}
        self.moving = []

    def pose(self) -> None:
        """Stand still."""
