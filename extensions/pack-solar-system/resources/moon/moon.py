"""The Moon, at 1,000 km to the unit."""

from pathlib import Path

import numpy as np

from engine import globe
from engine.fields import Mapped
from engine.look import Wardrobe

RADIUS = 1.7374
# How many times as high as they are. At 1 it is almost smooth.
RELIEF = {"true": 1.0, "raised": 3.0, "bold": 4.5}
# Points around its middle.
DETAIL = {"distant": 360, "small": 720, "whole": 1440, "close": 2880}

# The map holds half metres above 10 km below the mean radius, in 16 bits.
BRIGHTEST, METRES_EACH, LOWEST_METRES = 65535, 0.5, -10_000
METRES_IN_UNIT = 1e6

HERE = Path(__file__).parent


class Moon:
    """Stands still: whoever puts it somewhere turns it."""

    def __init__(self, look: Wardrobe, relief: str, detail: str) -> None:
        elevation, colour = globe.load(HERE / "elevation.tif"), globe.load(HERE / "colour.tif")
        ground = look.surface("regolith", gives={"brightness": Mapped(colour), "height": Mapped(elevation)})
        ball = globe.Globe(DETAIL[detail])
        metres = globe.sample(globe.read(elevation), ball) * BRIGHTEST * METRES_EACH + LOWEST_METRES
        radii: np.ndarray = RADIUS + RELIEF[relief] * metres / METRES_IN_UNIT
        self.parts = {"whole": [ball.solid("Moon", radii, ground)]}


def build(look: Wardrobe, relief: str, detail: str) -> Moon:
    """Make it."""
    return Moon(look, relief, detail)
