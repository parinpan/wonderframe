"""Earth, at 1,000 km to the unit."""

import numpy as np

from engine import geometry as g
from engine import globe
from engine.fields import Kept, Mapped
from engine.look import Wardrobe

from .maps import dryness, land_and_ice

EQUATORIAL, POLAR = 6.3781, 6.3568
# How high land stands out of the sea, at its middle. True heights could not be seen.
COASTS = {"low": 0.075, "deep": 0.16}
# Points around the equator.
DETAIL = {"small": 1080, "whole": 1440}
SHELL_DETAIL = 360
CLOUDS_ABOVE = 0.11
AIR_REACH = 1.035  # times its own size


class Earth:
    """Stands still: whoever puts it somewhere turns it."""

    def __init__(self, look: Wardrobe, clouds: str, air: str, coasts: str, detail: str) -> None:
        ball = globe.Globe(DETAIL[detail])
        root = g.empty("Earth")
        ground = self._ground(look, ball, COASTS[coasts], root)
        shell = globe.Globe(SHELL_DETAIL)
        if clouds == "yes":
            shell.solid("EarthClouds", EQUATORIAL + CLOUDS_ABOVE, look.surface("clouds"), root)
        if air == "yes":
            shell.solid("EarthAir", EQUATORIAL * AIR_REACH, look.surface("air"), root)
        self.parts = {"whole": [root], "ground": [ground]}

    def _ground(self, look: Wardrobe, ball: globe.Globe, coasts: float, root: g.Solid) -> g.Solid:
        chart = globe.draw("earth", land_and_ice)
        gives = {
            "height": Mapped(chart, 0),
            "shallows": Mapped(chart, 1),
            "ice": Mapped(chart, 2),
            "dryness": Kept("dryness"),
        }
        radii = _sea_level(ball.latitudes) + coasts * globe.sample(globe.read(chart), ball)
        ground = ball.solid("EarthGround", radii, look.surface("land-and-sea", gives=gives), root)
        globe.keep(ground, "dryness", dryness(ball.longitudes, ball.latitudes))
        return ground


def _sea_level(latitudes: np.ndarray) -> np.ndarray:
    """It is a little flatter at the poles than a ball."""
    up = np.radians(latitudes)
    return EQUATORIAL * POLAR / np.hypot(POLAR * np.cos(up), EQUATORIAL * np.sin(up))


def build(look: Wardrobe, clouds: str, air: str, coasts: str, detail: str) -> Earth:
    """Make it."""
    return Earth(look, clouds, air, coasts, detail)
