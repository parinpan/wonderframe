"""A small crooked cottage with lit windows. Every seed is a different one."""

import math
import random

import numpy as np

from engine import geometry as g
from engine.look import Wardrobe

SHAPES = {"a": 2, "b": 3, "c": 4, "d": 5, "e": 6}
WIDTH = 0.42
ROOF_ROWS, ROOF_COLUMNS = 7, 8


class Cottage:
    """Its middle is over the origin, and its ridge runs along X."""

    def __init__(self, look: Wardrobe, dice: random.Random) -> None:
        self.look, self.root = look, g.empty("Cottage")
        self.length, self.height = dice.uniform(0.55, 0.8), dice.uniform(0.34, 0.5)
        self.peak = self.height + dice.uniform(0.26, 0.36)
        self._walls()
        for side in (-1, 1):
            self._roof(side)
        place = (self.length * 0.25, 0.04, self.peak + 0.02)
        self._block("CottageChimney", (0.045, 0.045, 0.16), "stone", place, 6)
        self.parts = {"whole": [self.root], "windows": self._windows()}

    def _block(self, name: str, radii: g.Point, role: str, place: g.Point, power: float) -> g.Solid:
        material = self.look.surface(role)
        return g.superellipsoid(name, radii, material, self.root, place, power=power, columns=24, rows=12)

    def _walls(self) -> None:
        plaster, half = self.look.surface("cottage-wall"), WIDTH / 2
        radii, middle = (self.length / 2, half, self.height / 2 + 0.06), (0, 0, self.height / 2 - 0.05)
        g.superellipsoid("CottageWalls", radii, plaster, self.root, middle, power=9)
        eaves = self.height - 0.06
        for end in (-1, 1):
            x = end * (self.length / 2 - 0.012)
            gable = [(x, -half, eaves), (x, half, eaves), (x, 0, self.peak - 0.02)]
            g.mesh("CottageGable", gable, [(0, 1, 2)], plaster, self.root, is_smooth=False)

    def _roof(self, side: int) -> None:
        """One slope, which sags a little."""
        eave, half = WIDTH / 2 + 0.07, self.length / 2 + 0.06
        drop = self.peak - self.height + 0.05
        points = [
            (x, side * eave * down, self.peak - drop * down - 0.035 * np.sin(down * math.pi))
            for down in np.linspace(0, 1, ROOF_ROWS)
            for x in np.linspace(-half, half, ROOF_COLUMNS)
        ]
        faces = g.grid(ROOF_ROWS, ROOF_COLUMNS)
        roof = g.mesh("CottageRoof", points, faces, self.look.surface("cottage-roof"), self.root)
        g.thicken(g.subdivide(roof, 1), 0.04, 0)

    def _windows(self) -> list[g.Solid]:
        places = [
            (x, y * (WIDTH / 2 + 0.004), self.height * 0.48)
            for x in (-self.length * 0.22, self.length * 0.2)
            for y in (-1, 1)
        ]
        sides = [self._block("CottageWindow", (0.05, 0.012, 0.065), "lit-window", place, 7) for place in places]
        end = (-self.length / 2 - 0.003, 0, self.height * 0.62)
        return [*sides, self._block("CottageWindow", (0.012, 0.045, 0.06), "lit-window", end, 7)]


def build(look: Wardrobe, shape: str) -> Cottage:
    """Make it."""
    return Cottage(look, random.Random(SHAPES[shape]))
