"""A room for explaining things: a bench, a crowded shelf, and lamps falling out of focus."""

import random

from engine import geometry as g
from engine.contract import Anchor, resource


@resource(
    "set.workshop", "2.0.0",
    "Workshop interior: timber bench, crowded shelf, small lamps far behind.",
    tags=("interior", "explain", "bench"),
    anchors={"bench": Anchor("The bench top"), "shelf": Anchor("The shelf on the far wall")},
    options={"shelf": ("high", "low")},
    slots={"bench": "timber", "shelf": "timber", "wall": "wall", "jars": "ware-a", "bottles": "ware-b", "books": "ware-c", "lamps": "flame"},
)
class Workshop:
    """The bench top is z = 0 and centred on the origin; the far wall is at y = 3.4."""

    mood = "interior"
    heights = {"high": 1.28, "low": 0.18}

    def __init__(self, look, shelf="high"):
        dice = random.Random(3)
        height = self.heights[shelf]
        self.bench = []
        for k in range(9):
            board = g.superellipsoid("BenchBoard", (2.6, 0.268, 0.06), look.surface("timber", f"bench-{k}", along="X"), power=14, columns=96, rows=16)
            board.location = (0.02 * (k % 2), 0.775 - 0.545 * k, -0.06 - 0.002 * (k % 3))
            self.bench.append(board)
        g.mesh("Wall", [(-6, 3.4, -5), (6, 3.4, -5), (6, 3.4, 6), (-6, 3.4, 6)], [(0, 1, 2, 3)], look.surface("wall"))
        self.shelf = g.superellipsoid("Shelf", (2.8, 0.26, 0.045), look.surface("timber", "shelf", along="X"), location=(0, 3.1, height), power=12)
        x = -2.2
        while x < 2.2:
            tall, wide = dice.uniform(0.2, 0.52), dice.uniform(0.07, 0.13)
            kind = dice.choice(("ware-a", "ware-b", "ware-c", "mechanism"))
            if kind == "ware-c":
                g.superellipsoid("ShelfBook", (wide * 0.35, 0.14, tall * 0.55), look.surface(kind), location=(x, 3.08, height + 0.045 + tall * 0.55), power=9, columns=32, rows=16)
            else:
                profile = [(0, 0), (wide * 0.7, 0), (wide, tall * 0.35), (wide * 0.85, tall * 0.7), (wide * 0.45, tall * 0.85), (wide * 0.55, tall), (0, tall)]
                g.lathe("ShelfJar", profile, look.surface(kind), sides=40, bevel=0.02).location = (x, 3.08, height + 0.045)
            x += wide * 2 + dice.uniform(0.03, 0.10)
        for x, above in ((-1.15, 0.18), (0.95, 0.18), (1.75, 0.77), (-1.9, 0.97)):
            g.superellipsoid("ShelfLamp", (0.028, 0.028, 0.036), look.surface("flame"), location=(x, 2.75, height + above), power=2, columns=20, rows=10)
            look.lamp((x, 2.65, height + above), 4, 0.06)
        self.anchors = {"bench": self.bench, "shelf": [self.shelf]}
