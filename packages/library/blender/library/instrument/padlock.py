"""A pin-tumbler padlock, sawn down the middle so the idea is the mechanism.

The key rises from below. Pins lie across the lock, pushed left by springs. The barrel
turns only when every gap between a key pin and its driver pin sits on the shear line;
`pose` refuses any other movement, so no film can open this lock with the wrong key.
"""

import math

import bpy

from engine import geometry as g
from engine.contract import Anchor, Driver, resource

BARREL, HEIGHTS = 0.32, (-0.80, -0.59, -0.38, -0.17, 0.04)
BORE, PIN = 0.074, 0.066
DRIVER, CEILING = 0.18, 0.84
KEY_BACK, KEY_EDGE, KEY_TIP, SHOULDER = -0.24, 0.05, 0.18, -1.12
REST = -0.13  # where a pin waits with no key behind it
CUTS = {"right": (-0.03, -0.10, 0.02, -0.07, -0.01), "wrong": (-0.10, 0.02, -0.06, 0.03, -0.11)}
# Two keys must never be mistaken for one key tried twice, so their heads differ.
HEADS = {"right": 96, "wrong": 6}
TRAVEL = 1.42
ROD_TOP = -1.92
LEG, LEG_RADIUS, LATCH_Z, BALL = 0.66, 0.13, 0.42, 0.11
CAM, SCOOP, NOTCH = 0.38, 0.09, 0.08
LIFT = 0.74
HEEL, TOE = -0.45, 0.24  # the long leg never leaves the body; the short one does
BLOCKED = 0.075  # a little more play than a real lock, so the jam can be seen
ALIGNED = 0.004
CASE = ((-0.96, -0.46, -1.06), (0.96, 0.46, 0.92))
SIZE, HEIGHT = 0.55, 1.62


def edge(height, cuts):
    """How far the key's cut edge reaches at a height, with the key fully in."""
    if height > KEY_TIP or height < SHOULDER:
        return -1.0
    valleys = min(cut + max(0.0, abs(height - z) - 0.028) * 1.1 for z, cut in zip(HEIGHTS, cuts))
    return min(KEY_EDGE, valleys, KEY_BACK + 0.06 + (KEY_TIP - height) * 1.1)


def pin_foot(height, key, cuts):
    """Where the key holds the pin at `height`, for a key that is `key` of the way in."""
    drop = (1 - key) * TRAVEL
    touches = (edge(height + drop + d / 200, cuts) - max(0.0, abs(d / 200) - 0.02) * 0.95 for d in range(-13, 14))
    return max(REST, *touches)


@resource(
    "instrument.padlock", "1.0.0",
    "Pin-tumbler padlock cut in half: key, five pin pairs, shear line, ball latch and sprung shackle.",
    tags=("lock", "key", "security", "mechanism", "engineering", "explain"),
    anchors={
        "whole": Anchor("The lock, shackle and key"),
        "case": Anchor("The whole body, with its front half"),
        "body": Anchor("The lock itself: back half and shackle"),
        "works": Anchor("The barrel and every pin: frame this to explain"),
        "pins": Anchor("All five pin pairs"),
        "key-pins": Anchor("The pins that touch the key"),
        "driver-pins": Anchor("The sprung pins behind them"),
        "shear-line": Anchor("The edge of the barrel, marked in red"),
        "key": Anchor("The key"),
        "latch": Anchor("The cam and balls that hold the shackle"),
        "shackle": Anchor("The steel loop"),
    },
    drivers={
        "open-case": Driver("Swings the front half away on its hinge", {"shut": 0, "open": 1}, "shut", 1.3, "settle"),
        "key": Driver("Slides the key in from below", {"out": 0, "waiting": 0.12, "in": 1}, "waiting", 1.3, "cruise"),
        "turn": Driver("Turns the barrel", {"home": 0, "blocked": BLOCKED, "open": 1}, "home", 0.9, "settle"),
        "shackle": Driver("Springs the shackle up", {"shut": 0, "open": 1}, "shut", 0.35, "settle"),
        "swing": Driver("Swings the freed shackle aside", {"home": 0, "aside": 1}, "home", 0.8, "settle"),
    },
    options={"key": ("right", "wrong")},
    reveals={"case": {"cutaway": ("open-case", "open")}},
    slots={
        "case": "structure", "section": "structure-cut", "barrel": "mechanism", "barrel section": "mechanism-cut",
        "key": "metal-bright", "key pins": "pair-a", "driver pins": "pair-b", "springs": "metal-fine",
        "shackle": "metal-bright", "shear line": "attention", "stand": "timber",
    },
    sources=("https://en.wikipedia.org/wiki/Pin_tumbler_lock", "https://en.wikipedia.org/wiki/Padlock"),
)
class Padlock:
    def __init__(self, look, key="right"):
        self.cuts, self.key_shape = CUTS[key], key
        self.lengths = [BARREL - cut for cut in CUTS["right"]]
        self.root = g.empty("Padlock")
        self.root.scale, self.root.location = (SIZE,) * 3, (0, 0, HEIGHT)
        self._case(look)
        self._barrel(look)
        self._key(look)
        self._pins(look)
        self._latch(look)
        self._stand(look)
        self.anchors = {
            "whole": [self.back, self.shackle, self.bow],
            "case": [self.front, self.back],
            "body": [self.back, self.shackle],
            "works": [self.barrel, *self.key_pins, *self.drivers],
            "pins": self.key_pins + self.drivers,
            "key-pins": self.key_pins,
            "driver-pins": self.drivers,
            "shear-line": self.line,
            "key": [self.blade, self.bow],
            "latch": [self.cam, *self.balls],
            "shackle": [self.shackle],
        }
        self.moving = [self.hinge, self.axle, self.key, self.rod, self.heel, *self.key_pins, *self.drivers, *self.balls, *self.springs]
        # The front half is meant to hide what is inside until it opens.
        self.covers = [self.front]

    def pose(self, open_case, key, turn, shackle, swing):
        self.hinge.rotation_euler.z = math.radians(-168 * open_case)
        self.key.location.z = -(1 - key) * TRAVEL
        self.rod.scale.z = HEIGHT / SIZE + ROD_TOP + self.key.location.z
        for k, height in enumerate(HEIGHTS):
            foot = pin_foot(height, key, self.cuts)
            top = foot + self.lengths[k]
            if turn > BLOCKED and (key < 1 or abs(top - BARREL) > ALIGNED):
                raise ValueError("the barrel cannot turn: a pin is across the shear line")
            self.key_pins[k].location.x = foot
            self.drivers[k].location.x = top
            spring = self.springs[k]
            spring.location.x = top + DRIVER
            spring.data.shape_keys.key_blocks["Squeezed"].value = (self.slack - (CEILING - top - DRIVER)) / self.slack
        self.axle.rotation_euler.z = math.radians(-90 * turn)
        reach = cam_reach(90 * turn) + BALL
        if shackle > 0.01 and reach + BALL > LEG - LEG_RADIUS:
            raise ValueError("the shackle cannot rise: the balls still hold it")
        for side, ball in zip((-1, 1), self.balls):
            ball.location.x = side * reach
        if swing > 0 and shackle < 1:
            raise ValueError("the shackle cannot swing: its short leg is still in the body")
        self.heel.location.z = LIFT * shackle
        self.heel.rotation_euler.z = math.radians(-58 * swing)

    def _case(self, look):
        low, high = CASE
        case, section = look.surface("structure"), look.surface("structure-cut")
        self.hinge = g.empty("CaseHinge", (low[0] - 0.02, 0, 0), self.root)
        halves = []
        for name, y in (("CaseBack", (0, 2)), ("CaseFront", (-2, 0))):
            half = g.rounded_box(name, low, high, 0.15, case)
            g.carve(half, self._cavities(), keep=g.rounded_box("Half", (-3, y[0], -3), (3, y[1], 3), 0, None))
            g.paint_section(half, section, facing=-1 if y[0] == 0 else 1)
            g.dress_edges(half, 0.008)
            halves.append(half)
        self.back, self.front = halves
        self.back.parent = self.root
        self.front.parent, self.front.location = self.hinge, (0.98 * 1.0, 0, 0)
        brass = look.surface("mechanism")
        for z in (-0.72, 0.58):
            g.lathe("HingeKnuckle", [(0, -0.12), (0.045, -0.12), (0.045, 0.12), (0, 0.12)], brass, self.root, 32, 0.012).location = (low[0] - 0.02, 0, z)
        for x in (-0.8, 0.8):
            for z in (-0.9, 0.76):
                rivet = g.lathe("Rivet", [(0, 0), (0.058, 0), (0.05, 0.022), (0.02, 0.034), (0, 0.034)], brass, self.hinge, 40, 0.01)
                rivet.rotation_euler.x, rivet.location = math.radians(90), (x + 0.98, low[1], z)
        red = look.surface("attention")
        gaps = [-1.02, *HEIGHTS, 0.22]
        self.line = []
        for k, (a, b) in enumerate(zip(gaps, gaps[1:])):
            start, end = a + (BORE + 0.006 if k else 0), b - (BORE + 0.006 if k < len(HEIGHTS) else 0)
            strip = g.rounded_box(f"ShearLine{k}", (BARREL - 0.022, -0.02, start), (BARREL + 0.022, 0.01, end), 0.006, red, self.root, 2)
            self.line.append(strip)

    @staticmethod
    def _cavities():
        bores = [g.rod("Bore", (0.1, 0, z), (CEILING, 0, z), BORE) for z in HEIGHTS]
        legs = [g.rod("LegHole", (side * LEG, 0, foot - 0.05), (side * LEG, 0, 2), LEG_RADIUS + 0.012, sides=64) for side, foot in ((-1, HEEL), (1, TOE))]
        return [
            g.rod("BarrelHole", (0, 0, -2), (0, 0, 0.27), BARREL + 0.004, sides=96),
            *bores, *legs,
            g.rod("CamSpace", (0, 0, 0.25), (0, 0, 0.59), CAM + 0.025, sides=96),
            g.rod("BallTrack", (-LEG, 0, LATCH_Z), (LEG, 0, LATCH_Z), BALL + 0.008),
        ]

    def _barrel(self, look):
        self.axle = g.empty("Axle", (0, 0, 0), self.root)
        brass, section = look.surface("mechanism"), look.surface("mechanism-cut")
        self.barrel = g.rod("Barrel", (0, 0, -1.075), (0, 0, 0.255), BARREL - 0.004, brass, sides=96)
        keyway = g.rounded_box("Keyway", (KEY_BACK - 0.012, -0.05, -1.2), (KEY_EDGE + 0.02, 0.05, KEY_TIP + 0.02), 0, None)
        bores = [g.rod("Bore", (REST - 0.02, 0, z), (0.5, 0, z), BORE) for z in HEIGHTS]
        g.carve(self.barrel, [keyway, *bores], keep=g.rounded_box("Half", (-1, 0, -2), (1, 1, 2), 0, None))
        g.paint_section(self.barrel, section)
        g.dress_edges(self.barrel, 0.006)
        self.barrel.parent = self.axle

    def _key(self, look):
        metal, brass = look.surface("metal-bright"), look.surface("mechanism")
        self.key = g.empty("Key", (0, 0, 0), self.axle)
        steps = [SHOULDER + (KEY_TIP - SHOULDER) * k / 260 for k in range(261)]
        outline = [(edge(z, self.cuts), z) for z in steps] + [(KEY_BACK, KEY_TIP - 0.03), (KEY_BACK, SHOULDER - 0.02), (KEY_BACK, -1.30), (0.10, -1.30), (0.10, SHOULDER - 0.02)]
        self.blade = g.dress_edges(g.plate("KeyBlade", outline, 0.072, metal, self.key), 0.007, 50)
        middle = (KEY_BACK + 0.10) / 2
        bow = g.lathe("KeyBow", [(0.17, -0.045), (0.36, -0.045), (0.40, -0.02), (0.40, 0.02), (0.36, 0.045), (0.17, 0.045), (0.145, 0.02), (0.145, -0.02)], metal, self.key, HEADS[self.key_shape], 0.02, ring=True)
        g.dress_edges(bow, 0.02, 40)
        bow.rotation_euler.x, bow.location = math.radians(90), (middle, 0, -1.62)
        self.bow = bow

    def _pins(self, look):
        a, b, wire = look.surface("pair-a"), look.surface("pair-b"), look.surface("metal-fine")
        self.key_pins, self.drivers, self.springs = [], [], []
        self.slack = CEILING - DRIVER - 0.13
        for k, height in enumerate(HEIGHTS):
            length = self.lengths[k]
            pin = g.lathe(f"KeyPin{k}", [(0, 0), (0.02, 0), (PIN, 0.05), (PIN, length - 0.003), (0, length - 0.003)], a, self.axle, 48, 0.008)
            driver = g.lathe(f"DriverPin{k}", [(0, 0.003), (PIN, 0.003), (PIN, DRIVER - 0.03), (PIN * 0.7, DRIVER), (0, DRIVER)], b, self.root, 48, 0.008)
            for part in (pin, driver):
                part.rotation_euler.y, part.location.z = math.radians(90), height
            spring = g.coil(f"Spring{k}", 0.046, 0.0085, 7, (self.slack, 0.0001), wire, self.root)
            spring.location.z = height
            self.key_pins.append(pin)
            self.drivers.append(driver)
            self.springs.append(spring)

    def _latch(self, look):
        brass, steel = look.surface("mechanism"), look.surface("metal-bright")
        sides = 144
        ring = [2 * math.pi * k / sides for k in range(sides)]
        vertices = [(cam_reach(math.degrees(a)) * shrink * math.cos(a), cam_reach(math.degrees(a)) * shrink * math.sin(a), z)
                    for shrink, z in ((0.96, 0.28), (1, 0.295), (1, 0.545), (0.96, 0.56)) for a in ring]
        faces = [(r * sides + k, r * sides + (k + 1) % sides, (r + 1) * sides + (k + 1) % sides, (r + 1) * sides + k) for r in range(3) for k in range(sides)]
        faces += [tuple(reversed(range(sides))), tuple(range(3 * sides, 4 * sides))]
        self.cam = g.mesh("Cam", vertices, faces, brass, self.axle)
        self.cam.data.set_sharp_from_angle(angle=math.radians(40))
        self.balls = [g.superellipsoid(f"Ball{side}", (BALL,) * 3, steel, self.root, (0, 0, LATCH_Z), 2, 48, 24) for side in (-1, 1)]
        arch = [(-LEG * math.cos(math.pi * k / 48), 0, 1.10 + LEG * math.sin(math.pi * k / 48)) for k in range(49)]
        leg = lambda foot: [foot + (1.10 - foot) * k / 24 for k in range(24)]
        path = [(-LEG, 0, z) for z in leg(HEEL)] + arch + [(LEG, 0, z) for z in reversed(leg(TOE))]
        curve = g.tube("ShackleCurve", path, LEG_RADIUS, steel)
        bpy.context.view_layer.update()
        self.shackle = g.link(bpy.data.objects.new("Shackle", bpy.data.meshes.new_from_object(curve.evaluated_get(bpy.context.evaluated_depsgraph_get()))))
        bpy.data.objects.remove(curve)
        notch = LEG - LEG_RADIUS - BALL + NOTCH
        g.carve(self.shackle, [g.superellipsoid("Notch", (BALL + 0.012,) * 3, None, None, (side * notch, 0, LATCH_Z), 2, 48, 24) for side in (-1, 1)])
        self.shackle.data.shade_smooth()
        self.shackle.data.set_sharp_from_angle(angle=math.radians(40))
        self.heel = g.empty("Heel", (-LEG, 0, 0), self.root)
        self.shackle.parent, self.shackle.location = self.heel, (LEG, 0, 0)

    def _stand(self, look):
        """Two posts carry the lock from behind; a rod lifts and turns the key."""
        brass, timber = look.surface("mechanism"), look.surface("timber")
        floor = -HEIGHT / SIZE
        g.lathe("StandBase", [(0, floor), (1.15, floor), (1.15, floor + 0.12), (1.02, floor + 0.2), (0, floor + 0.2)], timber, self.root, 128, 0.03).location.y = 0.25
        for side in (-1, 1):
            g.tube("StandPost", [(side * 0.8, 0.62, floor + 0.15), (side * 0.8, 0.62, -0.9), (side * 0.8, 0.62, -0.5), (side * 0.8, 0.5, -0.3), (side * 0.8, 0.4, -0.3)], 0.05, brass, self.root)
        # One unit long, hung from the key: `pose` telescopes it down to the bench.
        self.rod = g.tube("KeyRod", [(0, 0, 0), (0, 0, -0.3), (0, 0, -0.7), (0, 0, -1)], 0.035, brass, self.key)
        self.rod.location = (-0.07, 0, ROD_TOP)


def cam_reach(degrees):
    """The cam's radius on the side of a ball, after turning. Its two hollows sit a quarter turn away."""
    away = abs((degrees % 180) - 90) / 46
    hollow = 0.0 if away >= 1 else (1 - away * away) ** 2
    return CAM - SCOOP * hollow
