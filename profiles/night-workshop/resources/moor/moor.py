"""A mossy crest at night. Pip's mark is the origin, and the view opens towards +Y."""

import math
import random
from dataclasses import dataclass

import numpy as np
from assets.night_workshop.cottage.cottage import Cottage
from assets.night_workshop.stone.stone import rolled
from mathutils import Vector, noise

from engine import geometry as g
from engine.fibres import Growth, grow
from engine.look import Wardrobe

from .pine import grown

GRASS = {"full": 1.0, "light": 0.5}
SEED = 4
POINTS, SPAN = 150, 13.0  # of the ground, each way
MOSS = {"length": 0.075, "children": 22, "thickness": 0.0042, "rough": 0.03, "clump": 0.35}
STRAW = {"length": 0.21, "children": 5, "thickness": 0.0036, "rough": 0.05, "clump": 0.2}
GROWS = {"taper": 0.25, "uneven": 0.15, "wander": 0.25}
MOSS_FIBRES, STRAW_FIBRES = 26000, 2300
# Where each stone lies, and its size.
STONES = ((-0.62, 0.18, 0.16), (-0.80, -0.06, 0.08), (0.95, -0.5, 0.11), (-1.5, -1.0, 0.2), (1.9, 0.7, 0.24))


@dataclass(frozen=True)
class Ridge:
    """A hill in the distance, and the trees along it."""

    distance: float
    height: float
    width: float
    drop: float  # how far below the crest it begins
    trees: int = 0
    tree_size: float = 1


RIDGES = {
    "a": Ridge(17, 1.1, 44, 2.3, trees=46),
    "b": Ridge(34, 3.1, 84, 2.7, trees=70, tree_size=1.7),
    "c": Ridge(62, 7.2, 150, 3.1),
    "d": Ridge(110, 15.0, 260, 3.5),
}
RIDGE_COLUMNS, RIDGE_ROWS, RIDGE_ROUGH = 160, 10, 0.35
TREE_SINKS = 0.15
# The village is on the nearest ridge, where no trees are.
CLEARING = (-5.6, -0.3)
COTTAGES = (-4.6, -3.7, -2.9, -1.9, -1.1)
COTTAGE_SIZE = 0.95


class Moor:
    """Nothing of it moves."""

    def __init__(self, look: Wardrobe, grass: float, *, has_village: bool) -> None:
        self.look, self.has_village = look, has_village
        self.dice = random.Random(SEED)
        ground = self._ground(grass)
        for k, (x, y, size) in enumerate(STONES):
            self._stone(x, y, size, k + 3)
        hills = [self._ridge(name, ridge, SEED + k * 3.7) for k, (name, ridge) in enumerate(RIDGES.items())]
        self.parts = {"crest": [ground], "hills": hills}
        self.marks = {"crest": g.empty("MoorCrest")}

    def _ground(self, grass: float) -> g.Solid:
        along = np.linspace(-SPAN / 2, SPAN / 2, POINTS)
        points = [(x, y, _height(x, y)) for y in along for x in along]
        ground = g.mesh("Moor", points, g.grid(POINTS, POINTS), self.look.surface("moor-ground"))
        cover = ground.vertex_groups.new(name="moss")
        for point in ground.data.vertices:
            cover.add([point.index], _moss_at(point.co.x, point.co.y), "REPLACE")
        moss = Growth(count=int(MOSS_FIBRES * grass), seed=SEED, **MOSS, **GROWS)
        straw = Growth(count=int(STRAW_FIBRES * grass), seed=SEED + 1, **STRAW, **GROWS)
        for role, growth in (("moss", moss), ("straw", straw)):
            grow(ground, self.look.surface(role), growth, "moss")
        return ground

    def _stone(self, x: float, y: float, size: float, seed: int) -> None:
        self.dice.seed(seed)
        stone = rolled(self.look, seed, self.dice)
        stone.location, stone.scale = (x, y, _height(x, y) + size * 0.18), (size,) * 3

    def _ridge(self, name: str, ridge: Ridge, seed: float) -> g.Solid:
        points = [
            _on_ridge(ridge, column / (RIDGE_COLUMNS - 1) - 0.5, row / (RIDGE_ROWS - 1), seed)
            for row in range(RIDGE_ROWS)
            for column in range(RIDGE_COLUMNS)
        ]
        faces = g.grid(RIDGE_ROWS, RIDGE_COLUMNS)
        hill = g.mesh(f"Hill-{name}", points, faces, self.look.surface(f"hill-{name}"))
        hill.location.z = -ridge.drop
        crest = points[-RIDGE_COLUMNS:]
        is_settled = self.has_village and name == "a"
        if ridge.trees:
            self._plant(name, ridge, crest, is_settled=is_settled)
        if is_settled:
            self._village(ridge, crest)
        return hill

    def _plant(self, name: str, ridge: Ridge, crest: list[g.Point], *, is_settled: bool) -> None:
        needles, (west, east) = self.look.surface(f"pines-{name}"), CLEARING
        for tree in range(ridge.trees):
            x, y, z = self.dice.choice(crest)
            if is_settled and west < x < east:
                continue
            place = (x, y - self.dice.uniform(0.1, 0.5) * ridge.height, z - ridge.drop - TREE_SINKS)
            size = self.dice.uniform(0.55, 1.05) * ridge.tree_size
            self.dice.seed(tree)
            grown(needles, size, tree, self.dice).location = place

    def _village(self, ridge: Ridge, crest: list[g.Point]) -> None:
        for k, x in enumerate(COTTAGES):
            _, y, z = min(crest, key=lambda point: abs(point[0] - x))
            turn, back = self.dice.uniform(-0.5, 0.5), k % 2
            self.dice.seed(k + 2)
            home = Cottage(self.look, self.dice).root
            home.location = (x, y - 0.45 - 0.3 * back, z - ridge.drop - 0.03 - 0.13 * back)
            home.scale, home.rotation_euler.z = (COTTAGE_SIZE,) * 3, turn


def _height(x: float, y: float) -> float:
    """How high the ground is: a crest that rolls, and is level where somebody stands."""
    crest = -0.030 * x * x - 0.055 * max(0.0, y) ** 2 - 0.012 * min(0.0, y) ** 2
    broad, fine = (noise.noise(Vector((x * by, y * by, seed))) for by, seed in ((0.45, 3.0), (1.9, 9.0)))
    return crest + (0.16 * broad + 0.035 * fine) * min(1.0, (math.hypot(x, y) / 1.1) ** 2)


def _moss_at(x: float, y: float) -> float:
    """How thickly moss grows: in patches, thin where somebody stands, and thinner far away."""
    distance = math.hypot(x, y)
    patch = 0.62 + 0.75 * noise.noise(Vector((x * 1.3, y * 1.3, 1.0)))
    return max(0.0, min(1.0, patch)) * min(1.0, max(0.15, distance / 0.6)) * (1.0 if distance < 4.5 else 0.5)


def _on_ridge(ridge: Ridge, across: float, up: float, seed: float) -> g.Point:
    broad, fine = noise.noise(Vector((across * 7, seed, 0))), noise.noise(Vector((across * 23, seed, 5)))
    top, foot = ridge.height * (0.62 + RIDGE_ROUGH * broad + 0.10 * fine), -0.6 * ridge.height
    y = ridge.distance - (1 - up) * ridge.height * 1.6
    return (across * ridge.width, y, foot + (top - foot) * math.sin(up * math.pi / 2))


def build(look: Wardrobe, grass: str, village: str) -> Moor:
    """Make it."""
    return Moor(look, GRASS[grass], has_village=village == "yes")
