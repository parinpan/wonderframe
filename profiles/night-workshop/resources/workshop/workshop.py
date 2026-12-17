"""A room for explaining things: a bench, a crowded shelf, and lamps falling out of focus."""

import random
from collections.abc import Callable

from engine import geometry as g
from engine.look import Wardrobe

type Ware = tuple[str, bool]  # what it is made of, and whether it is a book

ARRANGEMENT_SEED = 3
SHELF_HEIGHTS = {"high": 1.28, "low": 0.18, "under": -1.0}
SHELF_THICKNESS = 0.045
WALL_Y, SHELF_Y, WARE_Y = 3.4, 3.1, 3.08
# Each time something is put on the shelf, one of these is picked.
FEW = ("ware-a", "ware-b", "ware-c", "mechanism")
KINDS = ("jar", "jar", "book", "mechanism")
# With this arrangement the fourth never comes up, so the shelf has four colours and not five.
MANY = ("ware-a", "ware-c", "ware-b", "ware-d", "ware-d")
BENCH_BOARDS = 9
# Where each lamp stands along the shelf, and how far above it.
LAMPS = ((-1.15, 0.18), (0.95, 0.18), (1.75, 0.77), (-1.9, 0.97))


class Workshop:
    """The bench top is z = 0 and centred on the origin."""

    def __init__(self, look: Wardrobe, shelf: str, wares: str) -> None:
        self.look = look
        self.shelf_z = SHELF_HEIGHTS[shelf]
        self.parts = {"bench": self._bench(), "shelf": [self._shelf()]}
        self._fill_shelf(random.Random(ARRANGEMENT_SEED), {"few": _one_of_few, "many": _one_of_many}[wares])
        self._lamps()
        self.marks = {"bench": g.empty("BenchMiddle")}

    def _bench(self) -> list[g.Solid]:
        boards = []
        for k in range(BENCH_BOARDS):
            timber = self.look.surface("timber", f"bench-{k}", along="X")
            board = g.superellipsoid("BenchBoard", (2.6, 0.268, 0.06), timber, power=14, columns=96, rows=16)
            # No two boards sit quite alike.
            board.location = (0.02 * (k % 2), 0.775 - 0.545 * k, -0.06 - 0.002 * (k % 3))
            boards.append(board)
        corners = [(-6, WALL_Y, -5), (6, WALL_Y, -5), (6, WALL_Y, 6), (-6, WALL_Y, 6)]
        g.mesh("Wall", corners, [(0, 1, 2, 3)], self.look.surface("wall"))
        return boards

    def _shelf(self) -> g.Solid:
        timber = self.look.surface("timber", "shelf", along="X")
        return g.superellipsoid(
            "Shelf", (2.8, 0.26, SHELF_THICKNESS), timber, location=(0, SHELF_Y, self.shelf_z), power=12
        )

    def _fill_shelf(self, dice: random.Random, pick: Callable[[random.Random], Ware]) -> None:
        x = -2.2
        while x < 2.2:
            tall, wide = dice.uniform(0.2, 0.52), dice.uniform(0.07, 0.13)
            role, is_book = pick(dice)
            if is_book:
                self._book(x, tall, wide, role)
            else:
                self._jar(x, tall, wide, role)
            x += wide * 2 + dice.uniform(0.03, 0.10)

    def _book(self, x: float, tall: float, wide: float, role: str) -> None:
        half = tall * 0.55
        place = (x, WARE_Y, self.shelf_z + SHELF_THICKNESS + half)
        size = (wide * 0.35, 0.14, half)
        g.superellipsoid("ShelfBook", size, self.look.surface(role), location=place, power=9, columns=32, rows=16)

    def _jar(self, x: float, tall: float, wide: float, role: str) -> None:
        profile = [
            (0, 0),
            (wide * 0.7, 0),
            (wide, tall * 0.35),
            (wide * 0.85, tall * 0.7),
            (wide * 0.45, tall * 0.85),
            (wide * 0.55, tall),
            (0, tall),
        ]
        jar = g.lathe("ShelfJar", profile, self.look.surface(role), sides=40, bevel=0.02)
        jar.location = (x, WARE_Y, self.shelf_z + SHELF_THICKNESS)

    def _lamps(self) -> None:
        for x, above in LAMPS:
            z = self.shelf_z + above
            flame = self.look.surface("flame")
            g.superellipsoid(
                "ShelfLamp", (0.028, 0.028, 0.036), flame, location=(x, 2.75, z), power=2, columns=20, rows=10
            )
            self.look.lamp("shelf-lamps", (x, 2.65, z), power=4, radius=0.06)


def _one_of_few(dice: random.Random) -> Ware:
    """Books are all alike, and so are bottles and jars."""
    role = dice.choice(FEW)
    return role, role == "ware-c"


def _one_of_many(dice: random.Random) -> Ware:
    """Anything may have any colour, but brass is always a jar."""
    kind = dice.choice(KINDS)
    return (kind if kind == "mechanism" else dice.choice(MANY)), kind == "book"


def build(look: Wardrobe, shelf: str, wares: str) -> Workshop:
    """Make the room, with its shelf where the film wants it and as full of colour."""
    return Workshop(look, shelf, wares)
