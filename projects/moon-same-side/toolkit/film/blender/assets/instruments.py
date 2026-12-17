"""Explaining machines: physical models in which the idea is the mechanism."""

import math
from dataclasses import dataclass

import bpy
import numpy as np

from assets import bodies
from kit import geometry as g
from kit import materials as m
from kit import palette as c
from kit.resource import resource

EARTH_RADIUS, ARM, RIDE = 0.40, 0.84, 0.47
SCALE = EARTH_RADIUS / bodies.EARTH_EQUATORIAL


@dataclass
class Orrery:
    root: bpy.types.Object
    earth: bpy.types.Object
    arm: bpy.types.Object
    moon: bpy.types.Object
    gear: bpy.types.Object

    def pose(self, orbit, moon_turn, earth_turn):
        """Degrees, anticlockwise from above. `moon_turn` is the Moon's true rotation:
        equal to `orbit` it is tidally locked; held at 0 it does not spin."""
        self.arm.rotation_euler.z = math.radians(orbit)
        self.moon.rotation_euler.z = math.radians(180 + moon_turn - orbit)
        self.earth.rotation_euler.z = math.radians(earth_turn)
        self.gear.rotation_euler.z = math.radians(-orbit * 2.5)


def cog(name, teeth, radius, thickness, material, parent, bore=0.35):
    """A spoked gear wheel with trapezoid teeth."""
    outline = []
    for t in range(teeth):
        for offset, reach in ((-0.30, 0.93), (-0.16, 1.0), (0.16, 1.0), (0.30, 0.93)):
            a = 2 * math.pi * (t + offset) / teeth
            outline.append((radius * reach * math.cos(a), radius * reach * math.sin(a)))
    n = len(outline)
    inner = [(radius * 0.80 * math.cos(2 * math.pi * k / n), radius * 0.80 * math.sin(2 * math.pi * k / n)) for k in range(n)]
    vertices = [(x, y, z) for z in (0, thickness) for ring in (outline, inner) for x, y in ring]
    faces = []
    for k in range(n):
        j = (k + 1) % n
        faces += [(2 * n + k, 2 * n + j, 3 * n + j, 3 * n + k), (k, n + k, n + j, j), (k, j, 2 * n + j, 2 * n + k), (n + k, 3 * n + k, 3 * n + j, n + j)]
    wheel = g.mesh(name, vertices, faces, material, parent, smooth=False)
    bevel = wheel.modifiers.new("Bevel", "BEVEL")
    bevel.width, bevel.segments = thickness * 0.14, 2
    for k in range(5):
        a = 2 * math.pi * k / 5
        spoke = [(radius * r * math.cos(a), radius * r * math.sin(a), thickness / 2) for r in np.linspace(0, 0.84, 5)]
        g.tube(f"{name}Spoke", spoke, [0.026, 0.021, 0.018, 0.020, 0.026], material, wheel)
    return wheel


@resource("instrument.orrery", "prop", "1.0.0", "Hand-cranked Earth-Moon orrery. Sizes to scale, distance shortened; a red pointer marks the Moon's near side.", ["earth", "moon", "orbit", "rotation", "tidal-locking", "explain"])
def orrery(location=(0, 0, 0), days=27):
    root = g.empty("Orrery", location)
    brass, polished = m.brass("orrery-brass", 0.32), m.brass("orrery-polished", 0.18)
    plate = m.enamel(tuple(v * 0.75 for v in c.INDIGO), "orrery-dial", 0.15)
    red = m.enamel(c.VERMILION, "orrery-pointer", 0.2)
    g.lathe("OrreryFoot", [(0, 0), (0.62, 0), (0.64, 0.02), (0.60, 0.05), (0.50, 0.07), (0.46, 0.10), (0, 0.10)], m.walnut("orrery-foot", 2.0), root, 128, 0.012)
    gear = cog("OrreryGear", 72, 0.90, 0.035, brass, root)
    gear.location.z = 0.105
    g.lathe("OrreryDial", [(0, 0.16), (1.0, 0.16), (1.005, 0.175), (1.0, 0.19), (0, 0.19)], plate, root, 160, 0.006)
    for r, width in ((1.0, 0.014), (0.70, 0.005), (0.50, 0.005)):
        ring = [(r * math.cos(a), r * math.sin(a), 0.190) for a in np.linspace(0, 2 * math.pi, 97)[:-1]]
        g.tube("OrreryRing", ring, width, polished, root, closed=True)
    for day in range(days):
        a = 2 * math.pi * day / 27.32
        long = day % 7 == 0
        tick = [(r * math.cos(a), r * math.sin(a), 0.190) for r in np.linspace(0.76 if long else 0.86, 0.955, 4)]
        g.tube("OrreryTick", tick, 0.0105 if long else 0.0055, polished, root)
    column = [(0, 0.19), (0.115, 0.19), (0.12, 0.205), (0.07, 0.225), (0.042, 0.25), (0.036, 0.32), (0.05, 0.335), (0.05, 0.35), (0.030, 0.36), (0.026, 0.42), (0, 0.42)]
    g.lathe("OrreryColumn", column, polished, root, 64, 0.008)

    tilt = g.empty("EarthTilt", (0, 0, RIDE + 0.36), root)
    tilt.rotation_euler.y = math.radians(23.4)
    earth = bodies.earth("OrreryEarth", cover=0, air=0, detail=1080, land_height=0.16, parent=tilt)
    earth.scale = (SCALE,) * 3
    for end in (-1, 1):
        pin = g.superellipsoid("EarthPin", (0.018, 0.018, 0.03), polished, tilt, (0, 0, end * (EARTH_RADIUS + 0.018)), 2.2, 24, 12)
    meridian = [((EARTH_RADIUS + 0.045) * math.cos(a), 0, (EARTH_RADIUS + 0.045) * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 25)]
    g.tube("EarthMeridian", meridian, 0.011, polished, tilt)

    arm = g.empty("OrreryArm", (0, 0, 0), root)
    g.lathe("ArmHub", [(0, 0.262), (0.075, 0.262), (0.08, 0.275), (0.075, 0.305), (0, 0.305)], brass, arm, 64, 0.008)
    strut = [(x, 0, 0.285 + 0.012 * math.sin(x * 6)) for x in np.linspace(-0.40, ARM, 12)]
    g.tube("ArmStrut", strut, np.interp(np.linspace(-0.40, ARM, 12), [-0.4, 0, ARM], [0.013, 0.021, 0.013]), brass, arm)
    g.superellipsoid("ArmCounterweight", (0.05, 0.062, 0.062), polished, arm, (-0.40, 0, 0.28), 2.3, 40, 20)
    g.lathe("ArmSocket", [(0, 0.262), (0.032, 0.262), (0.036, 0.275), (0.032, 0.315), (0.014, 0.33), (0.011, RIDE + 0.36 - 0.09), (0, RIDE + 0.36 - 0.09)], polished, arm, 40, 0.006).location.x = ARM
    moon = g.empty("OrreryMoonTurn", (ARM, 0, RIDE + 0.36), arm)
    ball = bodies.moon("OrreryMoon", detail=720, parent=moon)
    ball.scale = (SCALE,) * 3
    radius = bodies.MOON_RADIUS * SCALE
    needle = [(radius * 0.96, 0, 0), (radius + 0.05, 0, 0), (radius + 0.06, 0, 0), (radius + 0.19, 0, 0)]
    g.tube("NearSidePointer", needle, [0.010, 0.010, 0.046, 0.001], red, moon)
    return Orrery(root, earth, arm, moon, gear)
