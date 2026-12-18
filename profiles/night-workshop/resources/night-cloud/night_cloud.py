"""A thin bank of cloud. One unit wide, upright, facing -Y, with its middle at the origin."""

import math

from engine import geometry as g
from engine.look import Wardrobe

# How wide each kind is for its height.
SPREADS = {"bank": 124 / 17, "streak": 40 / 3}
CORNERS = ((-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0))


class NightCloud:
    """Only where it is along its own width changes, and only in `pose`."""

    def __init__(self, look: Wardrobe, kind: str) -> None:
        root = g.empty("NightCloud")
        # The surface fades out towards the edges of a square from -1 to 1, so the sheet is made as one and scaled.
        surface = look.surface(f"cloud-{kind}")
        self.sheet = g.mesh("NightCloudSheet", CORNERS, [range(4)], surface, root, is_smooth=False)
        self.sheet.scale = (0.5, 0.5 / SPREADS[kind], 1)
        self.sheet.rotation_euler.x = math.pi / 2
        self.sheet.visible_shadow = self.sheet.visible_diffuse = self.sheet.visible_glossy = False
        self.parts = {"whole": [root]}
        self.moving = [self.sheet]

    def pose(self, drift: float) -> None:
        """Slide along."""
        self.sheet.location.x = drift


def build(look: Wardrobe, kind: str) -> NightCloud:
    """Make it."""
    return NightCloud(look, kind)
