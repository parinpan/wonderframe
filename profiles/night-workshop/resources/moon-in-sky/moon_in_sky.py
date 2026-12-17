"""The Moon hung in a night sky. It has a radius of 1 and faces +X, with +Y to its east and +Z up."""

import math

import numpy as np

from engine import geometry as g
from engine.look import Wardrobe

# How it leans in the sky, in degrees.
LEANS = -18
# How far the sun stands from behind the viewer, in degrees, and how strong it is. From the side, craters show.
SUNS = {"full": (0, 9), "raking": (34, 7)}
SUN_FROM_ABOVE, SUN_WIDTH = 0.10, 0.01
# Both in radii of the Moon.
HALO_BEHIND, HALO_RADIUS = 1.336, 3.74
HALO_SIDES = 64


class MoonInSky:
    """Only its light changes, and only in `pose`."""

    def __init__(self, look: Wardrobe, lit: str) -> None:
        middle = g.empty("MoonMiddle")
        middle.rotation_euler.x = math.radians(LEANS)
        halo = self._halo(look)
        aside, self.strength = SUNS[lit]
        towards = (-1, math.sin(math.radians(aside)), -SUN_FROM_ABOVE)
        self.sun = look.sun("moon-sun", towards, self.strength, SUN_WIDTH, only=middle)
        self.parts, self.marks = {"whole": [middle, halo], "disc": [halo]}, {"middle": middle}
        self.moving = [self.sun] if self.sun else []

    def pose(self, shine: float) -> None:
        """Let more or less sunlight reach it."""
        if self.sun:
            self.sun.data.energy = self.strength * shine

    def _halo(self, look: Wardrobe) -> g.Solid:
        turns = np.arange(HALO_SIDES) * 2 * math.pi / HALO_SIDES
        rim = [(math.cos(turn), math.sin(turn), 0) for turn in turns]
        halo = g.mesh("Halo", rim, [range(HALO_SIDES)], look.surface("halo"))
        halo.location, halo.scale = (-HALO_BEHIND, 0, 0), (HALO_RADIUS,) * 3
        halo.rotation_euler.y = math.radians(-90)
        halo.visible_shadow = halo.visible_diffuse = halo.visible_glossy = False
        return halo


def build(look: Wardrobe, lit: str, detail: str) -> MoonInSky:
    """Make it. How finely the Moon is made is for the one that it contains."""
    return MoonInSky(look, lit)
