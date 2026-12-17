"""An orrery: turn the arm, and the Moon goes around Earth with one side always towards it.

The dial is 2 units across. The globes are the pack's own, and `resource.json` puts them on the marks.
"""

import math

import numpy as np
from assets.solar_system.earth.earth import EQUATORIAL
from assets.solar_system.moon.moon import RADIUS as MOON

from engine import geometry as g
from engine.look import Wardrobe

EARTH_RADIUS = 0.40
# Both globes are this many times their size. `resource.json` says the same.
SCALE = EARTH_RADIUS / EQUATORIAL
MOON_RADIUS = MOON * SCALE
EARTH_TILT = 23.4
DAYS_AROUND = 27.32
WEEK = 7

ARM_LENGTH, COUNTERWEIGHT_AT, RIDES_AT = 0.84, -0.40, 0.83
DIAL_TOP = 0.190
DIAL_RINGS = ((1.0, 0.014), (0.70, 0.005), (0.50, 0.005))
GEAR_TEETH, GEAR_RADIUS, GEAR_THICKNESS, GEAR_AT = 72, 0.90, 0.035, 0.105
GEAR_RATIO = -2.5
SPOKES = 5

FOOT = ((0, 0), (0.62, 0), (0.64, 0.02), (0.60, 0.05), (0.50, 0.07), (0.46, 0.10), (0, 0.10))
PLATE = ((0, 0.16), (1.0, 0.16), (1.005, 0.175), (1.0, DIAL_TOP), (0, DIAL_TOP))
COLUMN = (
    (0, 0.19),
    (0.115, 0.19),
    (0.12, 0.205),
    (0.07, 0.225),
    (0.042, 0.25),
    (0.036, 0.32),
    (0.05, 0.335),
    (0.05, 0.35),
    (0.030, 0.36),
    (0.026, 0.42),
    (0, 0.42),
)
HUB = ((0, 0.262), (0.075, 0.262), (0.08, 0.275), (0.075, 0.305), (0, 0.305))
SOCKET = (
    (0, 0.262),
    (0.032, 0.262),
    (0.036, 0.275),
    (0.032, 0.315),
    (0.014, 0.33),
    (0.011, RIDES_AT - 0.09),
    (0, RIDES_AT - 0.09),
)


class Orrery:
    """Centred on its column, with its foot at z = 0. The arm begins along +X."""

    def __init__(self, look: Wardrobe) -> None:
        self.bright, self.brass = look.surface("instrument-bright"), look.surface("instrument")
        root, machine = g.empty("Orrery"), g.empty("OrreryMachine")
        machine.parent = root
        g.lathe("OrreryFoot", FOOT, look.surface("stand", "orrery-foot"), machine, 128, bevel=0.012)
        self.gear = self._gear(machine)
        dial = self._dial(look, machine)
        g.lathe("OrreryColumn", COLUMN, self.bright, machine, 64, bevel=0.008)
        self.earth = self._earth(root, machine)
        self.arm = g.empty("OrreryArm", parent=root)
        carrier = self._arm(self.arm)
        self.moon = g.empty("OrreryMoon", (ARM_LENGTH, 0, RIDES_AT), self.arm)
        pointer = self._pointer(look, self.moon)
        self.parts = {
            "whole": [root],
            "machine": [machine, *carrier, pointer],
            "dial": [dial],
            "arm": [self.arm],
            "gear": [self.gear],
            "pointer": [pointer],
        }
        self.marks = {"earth": self.earth, "moon": self.moon}
        self.moving = [self.gear, self.earth, self.arm, self.moon]

    def pose(self, orbit: float, earth_spin: float, moon_slip: float) -> None:
        """Turn everything. The arm alone keeps one side of the Moon towards Earth."""
        self.arm.rotation_euler.z = math.radians(orbit)
        self.gear.rotation_euler.z = math.radians(orbit * GEAR_RATIO)
        self.earth.rotation_euler.z = math.radians(earth_spin)
        self.moon.rotation_euler.z = math.radians(180 + moon_slip)

    def _gear(self, parent: g.Solid) -> g.Solid:
        """Cut a wheel with sloping teeth, and give it spokes."""
        outline = [
            _around(GEAR_RADIUS * reach, (tooth + offset) / GEAR_TEETH)
            for tooth in range(GEAR_TEETH)
            for offset, reach in ((-0.30, 0.93), (-0.16, 1.0), (0.16, 1.0), (0.30, 0.93))
        ]
        count = len(outline)
        inner = [_around(GEAR_RADIUS * 0.80, side / count) for side in range(count)]
        points = [(x, y, z) for z in (0, GEAR_THICKNESS) for ring in (outline, inner) for x, y in ring]
        faces = []
        for here in range(count):
            after = (here + 1) % count
            under, over = (here, after), (2 * count + here, 2 * count + after)
            faces += [
                (*over, count + over[1], count + over[0]),
                (under[0], count + under[0], count + under[1], under[1]),
                (*under, over[1], over[0]),
                (count + under[0], count + over[0], count + over[1], count + under[1]),
            ]
        wheel = g.mesh("OrreryGear", points, faces, self.brass, parent, is_smooth=False)
        wheel.location.z = GEAR_AT
        bevel = wheel.modifiers.new("Bevel", "BEVEL")
        bevel.width, bevel.segments = GEAR_THICKNESS * 0.14, 2
        for spoke in range(SPOKES):
            path = [
                (*_around(GEAR_RADIUS * reach, spoke / SPOKES), GEAR_THICKNESS / 2) for reach in np.linspace(0, 0.84, 5)
            ]
            g.tube("OrrerySpoke", path, (0.026, 0.021, 0.018, 0.020, 0.026), self.brass, wheel)
        return wheel

    def _dial(self, look: Wardrobe, parent: g.Solid) -> g.Solid:
        """Enough ticks for the days that the Moon takes, with a longer one for each week."""
        dial = g.empty("OrreryDial", parent=parent)
        g.lathe("OrreryPlate", PLATE, look.surface("dial"), dial, 160, bevel=0.006)
        for radius, width in DIAL_RINGS:
            ring = [(*_around(radius, share), DIAL_TOP) for share in np.linspace(0, 1, 97)[:-1]]
            g.tube("OrreryRing", ring, width, self.bright, dial, is_closed=True)
        for day in range(int(DAYS_AROUND)):
            starts, width = (0.76, 0.0105) if day % WEEK == 0 else (0.86, 0.0055)
            tick = [(*_around(radius, day / DAYS_AROUND), DIAL_TOP) for radius in np.linspace(starts, 0.955, 4)]
            g.tube("OrreryTick", tick, width, self.bright, dial)
        return dial

    def _earth(self, root: g.Solid, machine: g.Solid) -> g.Solid:
        """Hold a leaning axis in half a ring, and return what turns on it."""
        # The globe hangs on an axis of its own, so that it is no part of the machine.
        frame, axis = g.empty("EarthFrame", (0, 0, RIDES_AT), machine), g.empty("EarthAxis", (0, 0, RIDES_AT), root)
        for each in (frame, axis):
            each.rotation_euler.y = math.radians(EARTH_TILT)
        for end in (-1, 1):
            place = (0, 0, end * (EARTH_RADIUS + 0.018))
            g.superellipsoid(
                "EarthPin", (0.018, 0.018, 0.03), self.bright, frame, place, power=2.2, columns=24, rows=12
            )
        reach = EARTH_RADIUS + 0.045
        meridian = [(reach * math.cos(up), 0, reach * math.sin(up)) for up in np.linspace(-np.pi / 2, np.pi / 2, 25)]
        g.tube("EarthMeridian", meridian, 0.011, self.bright, frame)
        return g.empty("OrreryEarth", parent=axis)

    def _arm(self, arm: g.Solid) -> list[g.Solid]:
        along = np.linspace(COUNTERWEIGHT_AT, ARM_LENGTH, 12)
        strut = [(x, 0, 0.285 + 0.012 * math.sin(x * 6)) for x in along]
        widths = np.interp(along, [COUNTERWEIGHT_AT, 0, ARM_LENGTH], [0.013, 0.021, 0.013])
        weight, weight_at = (0.05, 0.062, 0.062), (COUNTERWEIGHT_AT, 0, 0.28)
        socket = g.lathe("ArmSocket", SOCKET, self.bright, arm, 40, bevel=0.006)
        socket.location.x = ARM_LENGTH
        return [
            g.lathe("ArmHub", HUB, self.brass, arm, 64, bevel=0.008),
            g.tube("ArmStrut", strut, widths, self.brass, arm),
            g.superellipsoid("ArmCounterweight", weight, self.bright, arm, weight_at, power=2.3, columns=40, rows=20),
            socket,
        ]

    def _pointer(self, look: Wardrobe, moon: g.Solid) -> g.Solid:
        path = [(MOON_RADIUS * 0.96, 0, 0), *((MOON_RADIUS + past, 0, 0) for past in (0.05, 0.06, 0.19))]
        return g.tube("OrreryPointer", path, (0.010, 0.010, 0.046, 0.001), look.surface("pointer"), moon)


def _around(radius: float, share: float) -> tuple[float, float]:
    """A place on a circle, by how much of it has gone by from +X."""
    angle = 2 * math.pi * share
    return radius * math.cos(angle), radius * math.sin(angle)


def build(look: Wardrobe) -> Orrery:
    """Make it."""
    return Orrery(look)
