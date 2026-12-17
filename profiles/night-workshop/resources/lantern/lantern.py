"""A brass storm lantern with a live flame. It stands on z = 0, and is a third of a unit tall."""

import math

import numpy as np

from engine import geometry as g
from engine.look import Wardrobe

POWERS = {"low": 8, "high": 11}
BASE = ((0, 0), (0.075, 0), (0.08, 0.012), (0.075, 0.03), (0.05, 0.04), (0.05, 0.055), (0, 0.055))
CAP = ((0, 0.20), (0.058, 0.20), (0.062, 0.212), (0.035, 0.24), (0.03, 0.262), (0.018, 0.275), (0, 0.28))
RIB = ((0.052, 0.05), (0.062, 0.09), (0.064, 0.13), (0.056, 0.205))
FLAME = ((0, 0.07), (0.012, 0.078), (0.017, 0.098), (0.011, 0.128), (0.003, 0.152), (0, 0.156))
WIRE = 0.0035


class Lantern:
    """Only its light changes, and only in `pose`."""

    def __init__(self, look: Wardrobe, power: float) -> None:
        root, metal = g.empty("Lantern"), look.surface("lantern-metal")
        g.lathe("LanternBase", BASE, metal, root, bevel=0.006)
        g.lathe("LanternCap", CAP, metal, root, bevel=0.006)
        for k in range(4):
            turn = math.pi / 4 + k * math.pi / 2
            rib = [(out * math.cos(turn), out * math.sin(turn), z) for out, z in RIB]
            g.tube("LanternRib", rib, WIRE, metal, root)
        handle = [(0.062 * math.cos(a), 0, 0.235 + 0.095 * math.sin(a)) for a in np.linspace(0, math.pi, 11)]
        g.tube("LanternHandle", handle, WIRE, metal, root)
        flame = g.lathe("LanternFlame", FLAME, look.surface("lantern-flame"), root, sides=24, bevel=0.008)
        flame.visible_shadow = False
        self.power, self.light = power, look.lamp("lantern", (0, 0, 0.11), power, 0.03, root)
        self.parts = {"whole": [root], "flame": [flame]}
        self.moving = [self.light] if self.light else []

    def pose(self, glow: float) -> None:
        """Burn brighter or lower."""
        if self.light:
            self.light.data.energy = self.power * glow


def build(look: Wardrobe, flame: str) -> Lantern:
    """Make it."""
    return Lantern(look, POWERS[flame])
