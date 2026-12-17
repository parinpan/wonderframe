"""What the Night Workshop makes of every role, light and lens."""

from collections.abc import Callable
from dataclasses import dataclass
from functools import partial

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.look import Framing, Grade
from engine.shader import Colour

from . import materials as m
from . import palette as c

WARM, WARMER, COOL = (1.0, 0.80, 0.58), (1.0, 0.80, 0.64), (0.45, 0.60, 1.0)
CANDLE, FLAME = (1.0, 0.90, 0.74), (1.0, 0.42, 0.12)
NIGHT_AIR = 0.10

SURFACES: dict[str, Callable[..., bpy.types.Material]] = {
    "structure": partial(m.enamel, c.INDIGO, ripple=0.018),
    "structure-cut": partial(m.enamel, m.dim(c.HAZE, 0.26), wear=0.1, ripple=0.008),
    "mechanism": partial(m.metal, c.BRASS, polish=0.3),
    "mechanism-cut": partial(m.metal, m.dim(c.BRASS, 0.72), polish=0.42),
    "pair-a": partial(m.enamel, c.SHOAL, wear=0.15),
    "pair-b": partial(m.enamel, c.PLASTER, wear=0.1),
    "attention": partial(m.enamel, c.VERMILION, wear=0.1, lit=0.55),
    "metal-bright": partial(m.metal, c.NICKEL, polish=0.24),
    "metal-fine": partial(m.metal, c.NICKEL, polish=0.3),
    "timber": partial(m.walnut, scale=1.1),
    "wall": partial(m.felt, m.dim(c.TEAL, 0.35), scale=10),
    "ware-a": partial(m.enamel, c.TEAL, wear=0.4),
    "ware-b": partial(m.enamel, c.PLASTER_DARK, wear=0.4),
    "ware-c": partial(m.enamel, c.MUSTARD, wear=0.4),
    "flame": partial(m.glow, FLAME, strength=30),
}


@dataclass(frozen=True)
class AttentionLamp:
    """A small warm lamp that follows whatever matters now."""

    lamp: g.Solid
    offset: Vector

    def key(self, frame: int, look_at: Vector) -> None:
        """Hold it just off the viewer's shoulder, pointing at the subject."""
        self.lamp.location = look_at + self.offset
        self.lamp.keyframe_insert("location", frame=frame)


class NightWorkshop:
    """Cool light from the sky, warm light from human hands, and the subject where they meet."""

    framings = {  # noqa: RUF012  read only
        "wide": Framing(around=-13, above=5, focal=60, fstop=2.4, fill=0.98),
        "hero": Framing(around=-11, above=4, focal=60, fstop=2.8, fill=1.42),
        "explain": Framing(around=-9, above=5, focal=70, fstop=4.0, fill=0.94),
        "detail": Framing(around=17, above=11, focal=85, fstop=5.6, fill=0.98),
    }
    # Every shot creeps this much closer from start to end, so no picture is ever frozen.
    creep = 0.045
    aperture_blades = 9
    grade = Grade(
        view_transform="AgX",
        contrast="AgX - Medium High Contrast",
        shutter=0.45,
        bloom_strength=0.25,
        bloom_size=0.55,
        bloom_threshold=1.0,
    )

    def __init__(self, scene: bpy.types.Scene) -> None:
        self.scene = scene
        self._made: dict[str, bpy.types.Material] = {}

    def surface(self, role: str, name: str | None = None, **grain: str) -> bpy.types.Material:
        """Find or make the material for a role. A name sets one piece apart, such as a single board."""
        if role not in SURFACES:
            raise KeyError(f"the Night Workshop has no surface for {role}; it has {', '.join(SURFACES)}")
        name = name or role
        if name not in self._made:
            self._made[name] = SURFACES[role](name=name, **grain)
        return self._made[name]

    def lamp(self, location: tuple[float, float, float], power: float, radius: float) -> None:
        """Place a small practical light."""
        data = bpy.data.lights.new("Lamp", "POINT")
        data.energy, data.color, data.shadow_soft_size = power, c.LAMP, radius
        g.link(bpy.data.objects.new("Lamp", data)).location = location

    def light(self, mood: str, subject: Vector, size: float) -> None:
        """Light a set. `subject` is where the explanation happens and `size` its rough radius."""
        if mood != "interior":
            raise ValueError(f"the Night Workshop has no light for {mood}")
        self._fill_air(NIGHT_AIR)

        def placed(across: float, away: float, up: float) -> Vector:
            return subject + Vector((across, away, up)) * size

        area = size * size
        _area_light("Key", placed(-2.6, -3.2, 2.4), subject, 1.1 * size, 260 * area, WARM)
        _area_light("Window", placed(3.2, 1.6, 2.4), subject, 1.6 * size, 420 * area, COOL)
        # A broad card close to the camera: metal is only as bright as what it reflects.
        card = _area_light("Card", placed(1.0, -4.4, -0.4), subject, 6.5 * size, 55 * area, WARMER)
        card.visible_camera = False

    def attention(self) -> AttentionLamp:
        """Make the lamp the stage aims at whatever matters now."""
        offset = Vector((-0.9, -2.2, 1.1))
        lamp = _area_light("Attention", offset, Vector(), 0.35, 26.0, CANDLE)
        lamp.visible_glossy = False
        return AttentionLamp(lamp, offset)

    def _fill_air(self, strength: float) -> None:
        world = bpy.data.worlds.new("Air")
        self.scene.world = world
        world.use_nodes = True
        background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
        colour, power, *_ = background.inputs
        colour.default_value, power.default_value = (*c.INDIGO, 1), strength


def _area_light(name: str, location: Vector, target: Vector, size: float, power: float, colour: Colour) -> g.Solid:
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.energy, data.color = "DISK", size, power, colour
    light = g.link(bpy.data.objects.new(name, data))
    light.location = location
    light.rotation_euler = (target - location).to_track_quat("-Z", "Y").to_euler()
    return light
