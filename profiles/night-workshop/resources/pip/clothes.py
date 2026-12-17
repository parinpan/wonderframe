"""Pip's body, and what he wears over it: a poncho, a scarf whose tail follows him, mittens and boots."""

import math

import numpy as np
from mathutils import Matrix

from engine import geometry as g
from engine.fibres import Growth, grow
from engine.look import Wardrobe
from engine.skeleton import Skeleton

from .joints import SIDES
from .strips import UPWARDS, Cut, strip

# The poncho's outline, from the neck down, as (radius, height).
PONCHO = ((0.085, 0.455), (0.13, 0.425), (0.165, 0.37), (0.19, 0.30), (0.222, 0.21), (0.25, 0.135))
PONCHO_GRID = PONCHO_ROWS, PONCHO_COLUMNS = 26, 120
HEM_SWAYS = 0.35  # how much of the hem stays with the ground when the body leans
NAP = {"length": 0.009, "thickness": 0.0009, "taper": 0.25, "uneven": 0.15, "wander": 0.25, "rough": 0.006}
NAP_FIBRES, NAP_CHILDREN = 2200, 18

SCARF_TAIL = (
    (0.068, -0.135, 0.405),
    (0.085, -0.168, 0.375),
    (0.10, -0.178, 0.33),
    (0.11, -0.195, 0.27),
    (0.117, -0.205, 0.21),
    (0.12, -0.208, 0.155),
)
TASSELS = 7
BOOT_SHAFT = ((0.046, 0.06), (0.048, 0.10), (0.053, 0.15), (0.040, 0.155))


class Clothes:
    """Everything below the head. `parts` are for a film to point at."""

    def __init__(self, look: Wardrobe, bones: Skeleton, coat: float) -> None:
        self.look, self.bones = look, bones
        self.cloth = look.surface("pip-poncho", bends=True)
        self.knit = look.surface("pip-knit", bends=True)
        body = g.superellipsoid("PipBody", (0.125, 0.105, 0.16), self.cloth, location=(0, 0, 0.29), power=2.3)
        bones.carry(body, "body")
        poncho = self._poncho(coat)
        scarf = [*self._scarf_wraps(), self._scarf_tail(), *self._tassels()]
        arms = [part for side, x in SIDES.items() for part in self._arm(side, x)]
        boots = [part for side, x in SIDES.items() for part in self._boot(side, x)]
        self.parts = {"poncho": poncho, "scarf": scarf, "arms": arms, "boots": boots, "body": [body]}

    def _poncho(self, coat: float) -> list[g.Solid]:
        down = np.linspace(0, 1, PONCHO_ROWS)
        corners = np.linspace(0, 1, len(PONCHO))
        radii, heights = (np.interp(down, corners, [corner[k] for corner in PONCHO]) for k in (0, 1))
        rings = [_folded(*each) for each in zip(down, radii, heights, strict=True)]
        faces = [(here, below, beside_below, beside) for here, beside, beside_below, below in g.bands(*PONCHO_GRID)]
        poncho = g.mesh("PipPoncho", [point for ring in rings for point in ring], faces, self.cloth)
        g.subdivide(poncho, 1)
        g.face_outwards(poncho)
        g.thicken(poncho, 0.014, 1)
        self.bones.bend(poncho, _swaying(np.repeat(down, PONCHO_COLUMNS)))
        braids = [self._braid(rings[row], down[row], size) for row, size in ((-2, 0.0075), (-5, 0.004))]
        nap = Growth(count=int(NAP_FIBRES * coat), children=NAP_CHILDREN, clump=0, seed=4, **NAP)
        grow(poncho, self.look.surface("pip-nap"), nap)
        return [poncho, *braids]

    def _braid(self, ring: list[g.Point], down: float, size: float) -> g.Solid:
        path = np.array([*ring, ring[0]]) * (1.045, 1.045, 1)
        braid = strip("PipBraid", path, Cut([size] * len(path), size, 8, UPWARDS), self.knit)
        return self.bones.bend(braid.solid, _swaying(np.full(len(braid.along), down)))

    def _scarf_wraps(self) -> list[g.Solid]:
        around = np.linspace(0, 2 * math.pi, 49)
        wraps = []
        for inwards, size in ((0.0, 0.036), (0.034, 0.028)):
            path = [
                (
                    0.152 * math.cos(a) * (1 - inwards),
                    0.135 * math.sin(a) * (1 - inwards),
                    0.392 + 0.012 * math.sin(2 * a + 1) + inwards,
                )
                for a in around
            ]
            cut = Cut([size] * len(path), size * 0.85, face=UPWARDS)
            wraps.append(self.bones.carry(strip("PipScarfWrap", path, cut, self.knit).solid, "body"))
        return wraps

    def _scarf_tail(self) -> g.Solid:
        steps, corners = np.linspace(0, len(SCARF_TAIL) - 1, 30), np.array(SCARF_TAIL)
        path = np.stack([np.interp(steps, range(len(corners)), corners[:, k]) for k in range(3)], axis=1)
        tail = strip("PipScarfTail", path, Cut(np.linspace(0.03, 0.046, 30), 0.011), self.knit)
        along = tail.along
        shares = {
            "scarf1": np.clip(1.4 - 3 * along, 0, 1),
            "scarf2": np.clip(1 - np.abs(along - 0.52) * 3, 0, 1),
            "scarf3": np.clip(3 * along - 1.7, 0, 1),
        }
        return self.bones.bend(tail.solid, shares)

    def _tassels(self) -> list[g.Solid]:
        tassels = []
        for k in range(TASSELS):
            x = 0.082 + 0.0125 * k
            path = np.linspace((x, -0.208, 0.168), (x + 0.003 * (k % 3 - 1), -0.212, 0.116), 12)
            tassel = strip("PipTassel", path, Cut(np.linspace(0.0045, 0.006, 12), 0.005, 10), self.knit)
            tassels.append(self.bones.carry(tassel.solid, "scarf3"))
        return tassels

    def _arm(self, side: str, x: int) -> list[g.Solid]:
        shoulder, elbow = np.array([x * 0.095, -0.01, 0.375]), np.array([x * 0.205, -0.02, 0.30])
        wrist, u = np.array([x * 0.232, -0.04, 0.185]), np.linspace(0, 1, 20)[:, None]
        path = (1 - u) ** 2 * shoulder + 2 * u * (1 - u) * elbow + u * u * wrist
        sleeve = strip(f"PipArm-{side}", path, Cut(np.linspace(0.044, 0.038, 20), 0.038), self.cloth)
        lower = np.clip((sleeve.along - 0.35) / 0.35, 0, 1)
        self.bones.bend(sleeve.solid, {f"arm-{side}": 1 - lower, f"hand-{side}": lower})
        mitten = self.look.surface("pip-mittens", bends=True)
        hand = [
            ("Cuff", (0.046, 0.045, 0.019), self.knit, (x * 0.002, -0.001, -0.006), 2.8),
            ("Palm", (0.036, 0.03, 0.046), mitten, (x * 0.008, -0.008, -0.052), 2.3),
            ("Thumb", (0.014, 0.015, 0.026), mitten, (-x * 0.022, -0.02, -0.042), 2.2),
        ]
        return [
            sleeve.solid,
            *(
                self.bones.carry(
                    g.superellipsoid(f"Pip{name}-{side}", radii, material, location=wrist + offset, power=power),
                    f"hand-{side}",
                )
                for name, radii, material, offset, power in hand
            ),
        ]

    def _boot(self, side: str, x: int) -> list[g.Solid]:
        hide, middle = self.look.surface("pip-boots"), x * 0.078
        boot = g.superellipsoid(
            f"PipBoot-{side}", (0.056, 0.085, 0.05), hide, location=(middle, -0.018, 0.052), power=2.6
        )
        sole = g.superellipsoid(
            f"PipSole-{side}",
            (0.061, 0.091, 0.013),
            self.look.surface("pip-soles"),
            location=(middle, -0.018, 0.012),
            power=4,
        )
        shaft = g.lathe(f"PipShaft-{side}", BOOT_SHAFT, hide, bevel=0.006)
        shaft.data.transform(Matrix.Translation((middle, 0.02, 0)))
        return [self.bones.carry(part, f"foot-{side}") for part in (boot, sole, shaft)]


def _folded(down: float, radius: float, height: float) -> list[g.Point]:
    """One ring of the poncho: smooth at the neck, and in folds at the hem."""
    ring = []
    for angle in np.arange(PONCHO_COLUMNS) * 2 * np.pi / PONCHO_COLUMNS:
        wave = math.sin(7 * angle + 0.6)
        out = radius * (1 + down**1.6 * (0.085 * wave + 0.035 * math.sin(11 * angle + 2.0)))
        ring.append((out * math.cos(angle) * 1.02, out * math.sin(angle) * 0.88, height + 0.018 * down * wave))
    return ring


def _swaying(down: np.ndarray) -> dict[str, np.ndarray]:
    """How much each point goes with the body, and how much it stays behind."""
    return {"body": 1 - HEM_SWAYS * down, "root": HEM_SWAYS * down}
