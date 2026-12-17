"""A pin-tumbler padlock, sawn down the middle so the idea is the mechanism.

The key rises from below. Pins lie across the lock, pushed left by springs. The barrel turns only
when every gap between a key pin and its driver pin sits on the shear line. `pose` refuses any
other movement, so no film can open this lock with the wrong key.

Lengths are in the lock's own units, with x across, y away from the viewer and z up.
"""

import math
from dataclasses import dataclass

import bpy

from engine import cutting
from engine import geometry as g
from engine.contract import Contract, Driver, resource
from engine.look import Look

SCALE, STANDS_AT = 0.55, 1.62

# The body, as two opposite corners.
CASE_LOW, CASE_HIGH = (-0.96, -0.46, -1.06), (0.96, 0.46, 0.92)
HINGE_X = CASE_LOW[0] - 0.02
FRONT_OFFSET = 0.98  # from the hinge to the middle of the lock
OPEN_DEGREES = 168

# The barrel and its pins.
BARREL_RADIUS = 0.32
PIN_HEIGHTS = (-0.80, -0.59, -0.38, -0.17, 0.04)
BORE_RADIUS, PIN_RADIUS = 0.074, 0.066
DRIVER_LENGTH = 0.18
BORE_END = 0.84
PIN_REST = -0.13  # where a pin waits with no key behind it
SPRING_SQUEEZED = 0.13
ALIGNED = 0.004
BLOCKED = 0.075  # a little more play than a real lock, so the jam can be seen

# The key. Each cut is how far it lets its pin drop back.
CUTS = {"right": (-0.03, -0.10, 0.02, -0.07, -0.01), "wrong": (-0.10, 0.02, -0.06, 0.03, -0.11)}
# Two keys must never be mistaken for one key tried twice, so their heads differ.
BOW_SIDES = {"right": 96, "wrong": 6}
KEY_BACK, KEY_EDGE, KEY_TIP, KEY_SHOULDER = -0.24, 0.05, 0.18, -1.12
KEY_TRAVEL = 1.42
CUT_FLAT, CUT_SLOPE = 0.028, 1.1
PIN_POINT, PIN_SLOPE = 0.02, 0.95
ROD_TOP = -1.92

# The latch: a cam between two balls, which sit in notches in the shackle's legs.
LEG_X, LEG_RADIUS = 0.66, 0.13
LONG_LEG_FOOT, SHORT_LEG_FOOT = -0.45, 0.24  # the long leg never leaves the body; the short one does
ARCH_FOOT = 1.10
LATCH_Z, BALL_RADIUS = 0.42, 0.11
CAM_RADIUS, CAM_HOLLOW, NOTCH_DEPTH = 0.38, 0.09, 0.08
CAM_HOLLOW_DEGREES = 46
SHACKLE_LIFT, SWING_DEGREES = 0.74, 58

BLOCKED_DECLARATION = "The blocked barrel rocks about 7 degrees, more than a real lock would, so the jam can be seen."


@dataclass(frozen=True)
class KeyCut:
    """The shape filed into a key, and where it holds the pins."""

    depths: tuple[float, ...]

    def edge(self, height: float) -> float:
        """How far the cut edge reaches at a height, with the key fully in."""
        if height > KEY_TIP or height < KEY_SHOULDER:
            return -1.0
        valleys = min(
            depth + max(0.0, abs(height - pin) - CUT_FLAT) * CUT_SLOPE
            for pin, depth in zip(PIN_HEIGHTS, self.depths, strict=True)
        )
        tip = KEY_BACK + 0.06 + (KEY_TIP - height) * CUT_SLOPE
        return min(KEY_EDGE, valleys, tip)

    def pin_foot(self, height: float, inserted: float) -> float:
        """Where the pin at a height rests, for a key this much of the way in."""
        drop = (1 - inserted) * KEY_TRAVEL
        # The pin's tip is rounded, so look a little above and below its centre.
        offsets = [step / 200 for step in range(-13, 14)]
        touches = (
            self.edge(height + drop + offset) - max(0.0, abs(offset) - PIN_POINT) * PIN_SLOPE for offset in offsets
        )
        return max(PIN_REST, *touches)

    def outline(self) -> list[tuple[float, float]]:
        """The blade's silhouette, cut edge first."""
        steps = 260
        heights = [KEY_SHOULDER + (KEY_TIP - KEY_SHOULDER) * step / steps for step in range(steps + 1)]
        return [
            *((self.edge(height), height) for height in heights),
            (KEY_BACK, KEY_TIP - 0.03),
            (KEY_BACK, KEY_SHOULDER - 0.02),
            (KEY_BACK, -1.30),
            (0.10, -1.30),
            (0.10, KEY_SHOULDER - 0.02),
        ]


@dataclass(frozen=True)
class PinStack:
    """One key pin, the driver pin behind it and the spring behind that."""

    height: float
    key_pin_length: float
    key_pin: g.Solid
    driver: g.Solid
    spring: g.Solid

    @staticmethod
    def spring_room() -> float:
        """The spring's length with the pin as far back as it goes."""
        return BORE_END - DRIVER_LENGTH - SPRING_SQUEEZED

    def rest_on(self, foot: float) -> None:
        """Put the key pin's foot here, and everything behind it where that pushes it."""
        gap = self.gap_at(foot)
        room = BORE_END - gap - DRIVER_LENGTH
        self.key_pin.location.x = foot
        self.driver.location.x = gap
        self.spring.location.x = gap + DRIVER_LENGTH
        squeezed = self.spring.data.shape_keys.key_blocks["Squeezed"]
        squeezed.value = (self.spring_room() - room) / self.spring_room()

    def gap_at(self, foot: float) -> float:
        """Where the two pins meet."""
        return foot + self.key_pin_length


@resource(
    Contract(
        id="instrument.padlock",
        version="1.0.0",
        summary="Pin-tumbler padlock cut in half: key, five pin pairs, shear line, ball latch and sprung shackle.",
        tags=("lock", "key", "security", "mechanism", "engineering", "explain"),
        anchors={
            "whole": "The lock, shackle and key",
            "case": "The whole body, with its front half",
            "body": "The lock itself: back half and shackle",
            "works": "The barrel and every pin: frame this to explain",
            "pins": "All five pin pairs",
            "key-pins": "The pins that touch the key",
            "driver-pins": "The sprung pins behind them",
            "shear-line": "The edge of the barrel, marked in red",
            "key": "The key",
            "latch": "The cam and balls that hold the shackle",
            "shackle": "The steel loop",
        },
        drivers={
            "open-case": Driver("Swings the front half away on its hinge", {"shut": 0, "open": 1}, "shut", 1.3),
            "key": Driver(
                "Slides the key in from below", {"out": 0, "waiting": 0.12, "in": 1}, "waiting", 1.3, "cruise"
            ),
            "turn": Driver(
                "Turns the barrel",
                {"home": 0, "blocked": BLOCKED, "open": 1},
                "home",
                0.9,
                declare=BLOCKED_DECLARATION,
            ),
            "shackle": Driver("Springs the shackle up", {"shut": 0, "open": 1}, "shut", 0.35),
            "swing": Driver("Swings the freed shackle aside", {"home": 0, "aside": 1}, "home", 0.8),
        },
        options={"key": ("right", "wrong")},
        reveals={"case": {"cutaway": ("open-case", "open")}},
        slots={
            "case": "structure",
            "section": "structure-cut",
            "barrel": "mechanism",
            "barrel section": "mechanism-cut",
            "key": "metal-bright",
            "key pins": "pair-a",
            "driver pins": "pair-b",
            "springs": "metal-fine",
            "shackle": "metal-bright",
            "shear line": "attention",
            "stand": "timber",
        },
        sources=("https://en.wikipedia.org/wiki/Pin_tumbler_lock", "https://en.wikipedia.org/wiki/Padlock"),
    )
)
class Padlock:
    """Build it, then `pose` it. Nothing else moves it."""

    def __init__(self, look: Look, key: str = "right") -> None:
        self.look = look
        self.cut = KeyCut(CUTS[key])
        self.root = g.empty("Padlock", (0, 0, STANDS_AT))
        self.root.scale = (SCALE,) * 3
        self._build_case()
        self._build_shear_line()
        self._build_barrel()
        self._build_key(BOW_SIDES[key])
        self.stacks = [
            self._build_stack(k, height, depth)
            for k, (height, depth) in enumerate(zip(PIN_HEIGHTS, CUTS["right"], strict=True))
        ]
        self._build_latch()
        self._build_shackle()
        self._build_stand()
        self.anchors = self._name_parts()
        self.moving = [
            self.hinge,
            self.axle,
            self.key,
            self.rod,
            self.heel,
            *self.balls,
            *(part for stack in self.stacks for part in (stack.key_pin, stack.driver, stack.spring)),
        ]

    def pose(self, *, open_case: float, key: float, turn: float, shackle: float, swing: float) -> None:
        """Set every control at once. Raises if a real lock could not stand like this."""
        self.hinge.rotation_euler.z = math.radians(-OPEN_DEGREES * open_case)
        self._slide_key(key, turn)
        self._turn_barrel(turn, shackle)
        self._lift_shackle(shackle, swing)

    def _slide_key(self, inserted: float, turn: float) -> None:
        self.key.location.z = -(1 - inserted) * KEY_TRAVEL
        self.rod.scale.z = STANDS_AT / SCALE + ROD_TOP + self.key.location.z
        for stack in self.stacks:
            foot = self.cut.pin_foot(stack.height, inserted)
            is_clear = inserted == 1 and abs(stack.gap_at(foot) - BARREL_RADIUS) <= ALIGNED
            if turn > BLOCKED and not is_clear:
                raise ValueError("the barrel cannot turn: a pin is across the shear line")
            stack.rest_on(foot)

    def _turn_barrel(self, turn: float, shackle: float) -> None:
        self.axle.rotation_euler.z = math.radians(-90 * turn)
        reach = cam_reach(90 * turn) + BALL_RADIUS
        if shackle > 0.01 and reach + BALL_RADIUS > LEG_X - LEG_RADIUS:
            raise ValueError("the shackle cannot rise: the balls still hold it")
        left, right = self.balls
        left.location.x, right.location.x = -reach, reach

    def _lift_shackle(self, shackle: float, swing: float) -> None:
        if swing > 0 and shackle < 1:
            raise ValueError("the shackle cannot swing: its short leg is still in the body")
        self.heel.location.z = SHACKLE_LIFT * shackle
        self.heel.rotation_euler.z = math.radians(-SWING_DEGREES * swing)

    def _name_parts(self) -> dict[str, list[g.Solid]]:
        key_pins = [stack.key_pin for stack in self.stacks]
        drivers = [stack.driver for stack in self.stacks]
        return {
            "whole": [self.back, self.shackle, self.bow],
            "case": [self.front, self.back],
            "body": [self.back, self.shackle],
            "works": [self.barrel, *key_pins, *drivers],
            "pins": [*key_pins, *drivers],
            "key-pins": key_pins,
            "driver-pins": drivers,
            "shear-line": self.shear_line,
            "key": [self.blade, self.bow],
            "latch": [self.cam, *self.balls],
            "shackle": [self.shackle],
        }

    def _build_case(self) -> None:
        self.hinge = g.empty("CaseHinge", (HINGE_X, 0, 0), self.root)
        self.back = self._half_case("CaseBack", is_back=True)
        self.front = self._half_case("CaseFront", is_back=False)
        self.back.parent = self.root
        self.front.parent, self.front.location.x = self.hinge, FRONT_OFFSET

        brass = self.look.surface("mechanism")
        knuckle = [(0, -0.12), (0.045, -0.12), (0.045, 0.12), (0, 0.12)]
        for z in (-0.72, 0.58):
            g.lathe("HingeKnuckle", knuckle, brass, self.root, 32, 0.012).location = (HINGE_X, 0, z)
        dome = [(0, 0), (0.058, 0), (0.05, 0.022), (0.02, 0.034), (0, 0.034)]
        for x in (-0.8, 0.8):
            for z in (-0.9, 0.76):
                rivet = g.lathe("Rivet", dome, brass, self.hinge, 40, 0.01)
                rivet.rotation_euler.x = math.radians(90)
                rivet.location = (x + FRONT_OFFSET, CASE_LOW[1], z)

    def _half_case(self, name: str, *, is_back: bool) -> g.Solid:
        near, far = (0, 2) if is_back else (-2, 0)
        half = g.rounded_box(name, CASE_LOW, CASE_HIGH, 0.15, self.look.surface("structure"))
        section = self.look.surface("structure-cut")
        cutting.carve(half, case_cavities(), keep=g.rounded_box("Half", (-3, near, -3), (3, far, 3)))
        cutting.paint_section(half, section, faces_viewer=is_back)
        cutting.dress_edges(half, 0.008)
        return half

    def _build_shear_line(self) -> None:
        """Paint the edge of the barrel between the pins, never across them."""
        red = self.look.surface("attention")
        clearance = BORE_RADIUS + 0.006
        starts = [-1.02, *(height + clearance for height in PIN_HEIGHTS)]
        ends = [*(height - clearance for height in PIN_HEIGHTS), 0.22]
        self.shear_line = [
            g.rounded_box(
                f"ShearLine{k}",
                (BARREL_RADIUS - 0.022, -0.02, start),
                (BARREL_RADIUS + 0.022, 0.01, end),
                0.006,
                red,
                self.root,
                segments=2,
            )
            for k, (start, end) in enumerate(zip(starts, ends, strict=True))
        ]

    def _build_barrel(self) -> None:
        self.axle = g.empty("Axle", parent=self.root)
        brass, section = self.look.surface("mechanism"), self.look.surface("mechanism-cut")
        self.barrel = g.rod("Barrel", (0, 0, -1.075), (0, 0, 0.255), BARREL_RADIUS - 0.004, brass, sides=96)
        keyway = g.rounded_box("Keyway", (KEY_BACK - 0.012, -0.05, -1.2), (KEY_EDGE + 0.02, 0.05, KEY_TIP + 0.02))
        bores = [g.rod("Bore", (PIN_REST - 0.02, 0, z), (0.5, 0, z), BORE_RADIUS) for z in PIN_HEIGHTS]
        cutting.carve(self.barrel, [keyway, *bores], keep=g.rounded_box("Half", (-1, 0, -2), (1, 1, 2)))
        cutting.paint_section(self.barrel, section)
        cutting.dress_edges(self.barrel, 0.006)
        self.barrel.parent = self.axle

    def _build_key(self, bow_sides: int) -> None:
        metal = self.look.surface("metal-bright")
        self.key = g.empty("Key", parent=self.axle)
        self.blade = g.plate("KeyBlade", self.cut.outline(), 0.072, metal, self.key)
        cutting.dress_edges(self.blade, 0.007, 50)
        rim = [
            (0.17, -0.045),
            (0.36, -0.045),
            (0.40, -0.02),
            (0.40, 0.02),
            (0.36, 0.045),
            (0.17, 0.045),
            (0.145, 0.02),
            (0.145, -0.02),
        ]
        self.bow = g.lathe_ring("KeyBow", rim, metal, self.key, bow_sides, 0.02)
        cutting.dress_edges(self.bow, 0.02, 40)
        self.bow.rotation_euler.x = math.radians(90)
        self.bow.location = ((KEY_BACK + 0.10) / 2, 0, -1.62)

    def _build_stack(self, k: int, height: float, right_cut: float) -> PinStack:
        """Key pins are cut to length for the right key, as a locksmith would."""
        length = BARREL_RADIUS - right_cut
        tip = [(0, 0), (PIN_POINT, 0), (PIN_RADIUS, 0.05), (PIN_RADIUS, length - 0.003), (0, length - 0.003)]
        block = [
            (0, 0.003),
            (PIN_RADIUS, 0.003),
            (PIN_RADIUS, DRIVER_LENGTH - 0.03),
            (PIN_RADIUS * 0.7, DRIVER_LENGTH),
            (0, DRIVER_LENGTH),
        ]
        key_pin = g.lathe(f"KeyPin{k}", tip, self.look.surface("pair-a"), self.axle, 48, 0.008)
        driver = g.lathe(f"DriverPin{k}", block, self.look.surface("pair-b"), self.root, 48, 0.008)
        for pin in (key_pin, driver):
            pin.rotation_euler.y, pin.location.z = math.radians(90), height
        lengths = (PinStack.spring_room(), 0.0001)
        spring = g.coil(f"Spring{k}", 0.046, 0.0085, 7, lengths, self.look.surface("metal-fine"), self.root)
        spring.location.z = height
        return PinStack(height, length, key_pin, driver, spring)

    def _build_latch(self) -> None:
        self.cam = cam(self.look.surface("mechanism"), self.axle)
        steel = self.look.surface("metal-bright")
        self.balls = [
            g.superellipsoid(
                f"Ball{side}", (BALL_RADIUS,) * 3, steel, self.root, (0, 0, LATCH_Z), power=2, columns=48, rows=24
            )
            for side in (-1, 1)
        ]

    def _build_shackle(self) -> None:
        self.shackle = shackle(self.look.surface("metal-bright"))
        self.heel = g.empty("Heel", (-LEG_X, 0, 0), self.root)
        self.shackle.parent, self.shackle.location.x = self.heel, LEG_X

    def _build_stand(self) -> None:
        """Two posts carry the lock from behind; a rod lifts and turns the key."""
        brass, timber = self.look.surface("mechanism"), self.look.surface("timber")
        bench = -STANDS_AT / SCALE
        foot = [(0, bench), (1.15, bench), (1.15, bench + 0.12), (1.02, bench + 0.2), (0, bench + 0.2)]
        g.lathe("StandBase", foot, timber, self.root, 128, 0.03).location.y = 0.25
        for x in (-0.8, 0.8):
            post = [(x, 0.62, bench + 0.15), (x, 0.62, -0.9), (x, 0.62, -0.5), (x, 0.5, -0.3), (x, 0.4, -0.3)]
            g.tube("StandPost", post, 0.05, brass, self.root)
        # One unit long, hung from the key: `pose` telescopes it down to the bench.
        self.rod = g.tube("KeyRod", [(0, 0, 0), (0, 0, -0.3), (0, 0, -0.7), (0, 0, -1)], 0.035, brass, self.key)
        self.rod.location = (-0.07, 0, ROD_TOP)


def case_cavities() -> list[g.Solid]:
    """Everything hollow inside the body, as solids to cut away."""
    bores = [g.rod("Bore", (0.1, 0, z), (BORE_END, 0, z), BORE_RADIUS) for z in PIN_HEIGHTS]
    legs = [
        g.rod("LegHole", (x, 0, foot - 0.05), (x, 0, 2), LEG_RADIUS + 0.012, sides=64)
        for x, foot in ((-LEG_X, LONG_LEG_FOOT), (LEG_X, SHORT_LEG_FOOT))
    ]
    return [
        g.rod("BarrelHole", (0, 0, -2), (0, 0, 0.27), BARREL_RADIUS + 0.004, sides=96),
        *bores,
        *legs,
        g.rod("CamSpace", (0, 0, 0.25), (0, 0, 0.59), CAM_RADIUS + 0.025, sides=96),
        g.rod("BallTrack", (-LEG_X, 0, LATCH_Z), (LEG_X, 0, LATCH_Z), BALL_RADIUS + 0.008),
    ]


def cam(material: bpy.types.Material, parent: g.Solid) -> g.Solid:
    """Make the disc that turns with the barrel and lets the balls in."""
    sides = 144
    levels = ((0.96, 0.28), (1, 0.295), (1, 0.545), (0.96, 0.56))
    angles = [2 * math.pi * k / sides for k in range(sides)]
    reach = [cam_reach(math.degrees(angle)) for angle in angles]
    vertices = [
        (r * shrink * math.cos(angle), r * shrink * math.sin(angle), z)
        for shrink, z in levels
        for angle, r in zip(angles, reach, strict=True)
    ]
    caps = [tuple(reversed(range(sides))), tuple(range(3 * sides, 4 * sides))]
    disc = g.mesh("Cam", vertices, g.bands(len(levels), sides) + caps, material, parent)
    cutting.sharpen(disc, 40)
    return disc


def cam_reach(degrees: float) -> float:
    """Measure the cam on the side of a ball, after turning. Its two hollows sit a quarter turn away."""
    away = abs((degrees % 180) - 90) / CAM_HOLLOW_DEGREES
    hollow = 0.0 if away >= 1 else (1 - away * away) ** 2
    return CAM_RADIUS - CAM_HOLLOW * hollow


def shackle(steel: bpy.types.Material) -> g.Solid:
    """Bend the steel loop, and notch its legs for the balls."""
    long_leg = [(-LEG_X, 0, z) for z in leg_heights(LONG_LEG_FOOT)]
    short_leg = [(LEG_X, 0, z) for z in reversed(leg_heights(SHORT_LEG_FOOT))]
    bends = [math.pi * k / 48 for k in range(49)]
    arch = [(-LEG_X * math.cos(bend), 0, ARCH_FOOT + LEG_X * math.sin(bend)) for bend in bends]
    curve = g.tube("ShackleCurve", [*long_leg, *arch, *short_leg], LEG_RADIUS, steel)
    loop = cutting.solid_from(curve, "Shackle")

    notch_x = LEG_X - LEG_RADIUS - BALL_RADIUS + NOTCH_DEPTH
    size = (BALL_RADIUS + 0.012,) * 3
    notches = [
        g.superellipsoid("Notch", size, location=(x, 0, LATCH_Z), power=2, columns=48, rows=24)
        for x in (-notch_x, notch_x)
    ]
    cutting.carve(loop, notches)
    loop.data.shade_smooth()
    cutting.sharpen(loop, 40)
    return loop


def leg_heights(foot: float) -> list[float]:
    """Evenly spaced heights from a leg's foot up to the arch."""
    steps = 24
    return [foot + (ARCH_FOOT - foot) * step / steps for step in range(steps)]
