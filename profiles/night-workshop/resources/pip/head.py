"""Pip's head: a wool face, sunk in an enamel viewfinder with brass fittings."""

import math

import numpy as np
from mathutils import Matrix, Vector

from engine import geometry as g
from engine.fibres import Growth, grow
from engine.fields import Near
from engine.look import Wardrobe
from engine.skeleton import Skeleton

from .joints import EYE_RADIUS, EYE_X, EYE_Y, EYE_Z, HEAD, SIDES
from .strips import Cut, strip

CHEEKS = Near(((-0.145, -0.15, 0.638), (0.145, -0.15, 0.638)), reach=0.062, full=0.0124)
MOUTH = (0, -0.18, 0.595)
# The down leaves this much bare around each eye, as a share of its size, and around the mouth.
BARE_AROUND_EYE, BARE_AROUND_MOUTH = 1.15, 0.036
DOWN = {"length": 0.013, "thickness": 0.0011, "taper": 0.25, "uneven": 0.15, "wander": 0.25, "rough": 0.006}
DOWN_FIBRES, DOWN_CHILDREN = 2600, 26

HOOD_SECTION = ((-0.05, -0.155), (0.018, -0.165), (0.046, -0.12), (0.05, 0.08), (0.02, 0.135), (-0.05, 0.14))
BEZEL_SECTION = ((-0.012, -0.012), (0.012, -0.012), (0.012, 0.012), (-0.012, 0.012))
DIAL = ((0.0, 0), (0.05, 0), (0.05, 0.03), (0.04, 0.036), (0.034, 0.03), (0.0, 0.03))
BUTTON = ((0.0, 0), (0.036, 0), (0.036, 0.014), (0.026, 0.018), (0.026, 0.036), (0.0, 0.040))


class Head:
    """Everything that the head carries. `parts` are for a film to point at."""

    def __init__(self, look: Wardrobe, bones: Skeleton, coat: float) -> None:
        self.look, self.bones = look, bones
        face = self._face(coat)
        viewfinder = [*self._hood(), *self._fittings()]
        eyes, lids, brows = self._eyes(), self._lids(), self._brows()
        mouth = [self._mouth(), self._smile()]
        self.parts = {
            "head": [face, *viewfinder, *eyes, *lids, *brows, *mouth],
            "viewfinder": viewfinder,
            "face": [face],
            "eyes": eyes,
            "mouth": mouth,
        }

    def _face(self, coat: float) -> g.Solid:
        wool = self.look.surface("pip-face", gives={"cheeks": CHEEKS})
        face = g.superellipsoid("PipFace", (0.222, 0.185, 0.212), wool, location=HEAD, power=2.35)
        self._nose()
        cover = face.vertex_groups.new(name="down")
        eyes = [(x * EYE_X, EYE_Y, EYE_Z) for x in SIDES.values()]
        for point in face.data.vertices:
            near_eye = min(math.dist(point.co, eye) for eye in eyes)
            is_bare = near_eye <= EYE_RADIUS * BARE_AROUND_EYE or math.dist(point.co, MOUTH) <= BARE_AROUND_MOUTH
            cover.add([point.index], 0.0 if is_bare else 1.0, "REPLACE")
        down = Growth(count=int(DOWN_FIBRES * coat), children=DOWN_CHILDREN, clump=0, seed=3, **DOWN)
        grow(face, self.look.surface("pip-down"), down, "down")
        return self.bones.carry(face, "head")

    def _nose(self) -> None:
        wool = self.look.surface("pip-nose")
        nose = g.superellipsoid("PipNose", (0.023, 0.019, 0.017), wool, location=(0, -0.192, 0.645), power=2.2)
        self.bones.carry(nose, "head")

    def _hood(self) -> list[g.Solid]:
        enamel = self.look.surface("pip-hood")
        middle = _from_head(0, 0.142, 0)
        back = g.superellipsoid("PipHoodBack", (0.272, 0.062, 0.272), enamel, location=middle, power=3.6)
        return [
            self.bones.carry(each, "head")
            for each in (_square_ring("PipHood", 0.255, 0.125, HOOD_SECTION, enamel, HEAD), back)
        ]

    def _fittings(self) -> list[g.Solid]:
        brass = self.look.surface("pip-fittings")
        bezel = _square_ring("PipBezel", 0.222, 0.105, BEZEL_SECTION, brass, _from_head(0, -0.155, 0))
        rivets = [
            g.superellipsoid(
                "PipRivet",
                (0.011, 0.007, 0.011),
                brass,
                location=_from_head(x * 0.223, -0.168, z * 0.223),
                power=2,
                columns=20,
                rows=10,
            )
            for x in (-1, 1)
            for z in (-1, 1)
        ]
        dial = g.lathe("PipDial", DIAL, brass, bevel=0.006)
        dial.data.transform(Matrix.Translation(_from_head(0.302, -0.01, 0.07)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
        button = g.lathe("PipButton", BUTTON, brass, bevel=0.006)
        button.data.transform(Matrix.Translation(_from_head(-0.15, 0, 0.298)))
        arch = [(0.075 * math.cos(a), 0.01, 0.975 + 0.062 * math.sin(a)) for a in np.linspace(0, math.pi, 13)]
        handle = strip("PipHandle", arch, Cut([0.009] * len(arch), 0.009), brass).solid
        on_head = [self.bones.carry(each, "head") for each in (bezel, *rivets, dial, button)]
        return [*on_head, self.bones.carry(handle, "handle")]

    def _eyes(self) -> list[g.Solid]:
        bead, radii = self.look.surface("pip-eyes"), (EYE_RADIUS, EYE_RADIUS * 0.8, EYE_RADIUS * 1.12)
        return [
            self.bones.carry(
                g.superellipsoid(f"PipEye-{side}", radii, bead, location=(x * EYE_X, EYE_Y, EYE_Z), power=2), "eyes"
            )
            for side, x in SIDES.items()
        ]

    def _lids(self) -> list[g.Solid]:
        wool = self.look.surface("pip-lids")
        return [self.bones.carry(_lid(f"PipLid-{side}", x * EYE_X, wool), f"lid-{side}") for side, x in SIDES.items()]

    def _brows(self) -> list[g.Solid]:
        wool, along = self.look.surface("pip-brows"), np.linspace(-1, 1, 9)
        brows = []
        for side, x in SIDES.items():
            path = [(x * EYE_X + u * 0.034, -0.181 + 0.006 * abs(u), 0.782 + 0.008 * (1 - u * u)) for u in along]
            brow = strip(f"PipBrow-{side}", path, Cut([0.0095] * len(path), 0.008), wool).solid
            brows.append(self.bones.carry(brow, f"brow-{side}"))
        return brows

    def _mouth(self) -> g.Solid:
        wool = self.look.surface("pip-mouth")
        mouth = g.superellipsoid("PipMouth", (0.021, 0.012, 0.025), wool, location=(0, -0.178, 0.595), power=2.1)
        return self.bones.carry(mouth, "mouth")

    def _smile(self) -> g.Solid:
        path = [(0.036 * u, -0.1935 + 0.010 * u * u, 0.588 + 0.015 * u * u) for u in np.linspace(-1, 1, 15)]
        smile = strip("PipSmile", path, Cut([0.0062] * len(path), 0.006), self.look.surface("pip-smile"))
        return self.bones.carry(smile.solid, "smile")


def _from_head(x: float, y: float, z: float) -> Vector:
    return Vector(HEAD) + Vector((x, y, z))


def _lid(name: str, x: float, material: g.Material) -> g.Solid:
    """Part of a shell that rolls down over the bead."""
    columns, rows, shell = 28, 10, EYE_RADIUS * 1.17
    points = [
        (
            x + radius * math.cos(lift) * math.cos(angle),
            EYE_Y + radius * math.cos(lift) * math.sin(angle),
            EYE_Z + radius * 1.06 * math.sin(lift),
        )
        for radius in (shell, shell * 0.9)
        for lift in np.radians(90 * np.arange(rows + 1) / rows)
        for angle in np.arange(columns) * 2 * np.pi / columns
    ]
    outside = g.bands(rows + 1, columns)
    inner = (rows + 1) * columns
    inside = [tuple(inner + point for point in reversed(face)) for face in outside]
    rim = [(k, inner + k, inner + (k + 1) % columns, (k + 1) % columns) for k in range(columns)]
    lid = g.mesh(name, points, [*outside, *inside, *rim], material)
    g.face_outwards(lid)
    return lid


def _square_ring(
    name: str, half: float, corner: float, section: tuple, material: g.Material, centre: g.Point
) -> g.Solid:
    """Sweep a closed (outwards, depth) section around a square with round corners."""
    closed = g.soften([*section, section[0], section[1]], 0.014)[1:-1]
    middle, steps = np.array(centre, float), 12
    points = []
    for quarter, (x, z) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for step in range(steps + 1):
            angle = math.pi / 2 * (quarter + step / steps)
            outwards = np.array([math.cos(angle), 0, math.sin(angle)])
            edge = np.array([x * (half - corner), 0, z * (half - corner)]) + outwards * corner
            points += [edge + outwards * out + np.array([0, depth, 0]) + middle for out, depth in closed]
    faces = g.bands(len(points) // len(closed), len(closed), is_closed=True)
    ring = g.subdivide(g.mesh(name, points, faces, material), 1)
    g.face_outwards(ring)
    return ring
