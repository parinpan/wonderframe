
import bpy
from mathutils import Vector

from engine import geometry as g

from . import materials as m
from . import palette as c


def dim(colour, amount):
    return tuple(v * amount for v in colour)


SURFACES = {
    "structure": lambda name, **_: m.enamel(c.INDIGO, name, ripple=0.018),
    "structure-cut": lambda name, **_: m.enamel(dim(c.HAZE, 0.26), name, 0.1, ripple=0.008),
    "mechanism": lambda name, **_: m.metal(c.BRASS, name),
    "mechanism-cut": lambda name, **_: m.metal(dim(c.BRASS, 0.72), name, 0.42),
    "pair-a": lambda name, **_: m.enamel(c.SHOAL, name, 0.15),
    "pair-b": lambda name, **_: m.enamel(c.PLASTER, name, 0.1),
    "attention": lambda name, **_: m.enamel(c.VERMILION, name, 0.1, lit=0.55),
    "metal-bright": lambda name, **_: m.metal(c.NICKEL, name, 0.24),
    "metal-fine": lambda name, **_: m.metal(c.NICKEL, name, 0.3),
    "timber": lambda name, along="Z", **_: m.walnut(name, 1.1, along),
    "wall": lambda name, **_: m.felt(dim(c.TEAL, 0.35), name, 10),
    "ware-a": lambda name, **_: m.enamel(c.TEAL, name, 0.4),
    "ware-b": lambda name, **_: m.enamel(c.PLASTER_DARK, name, 0.4),
    "ware-c": lambda name, **_: m.enamel(c.MUSTARD, name, 0.4),
    "flame": lambda name, **_: m.glow((1.0, 0.42, 0.12), 30, name),
}


class NightWorkshop:
    """Cool light from the sky, warm light from human hands, and the subject where they meet."""

    # How each framing looks at its subject: degrees round and up, lens, aperture, and
    # the share of the picture area the subject fills.
    framings = {
        "wide": {"around": -13, "above": 5, "focal": 60, "fstop": 2.4, "fill": 0.98},
        "hero": {"around": -11, "above": 4, "focal": 60, "fstop": 2.8, "fill": 1.42},
        "explain": {"around": -9, "above": 5, "focal": 70, "fstop": 4.0, "fill": 0.94},
        "detail": {"around": 17, "above": 11, "focal": 85, "fstop": 5.6, "fill": 0.98},
    }
    # Every shot creeps this much closer from start to end, so no picture is ever frozen.
    creep = 0.045
    bloom = 0.25

    def __init__(self, scene):
        self.scene = scene
        self._made = {}

    def surface(self, role, name=None, **grain):
        name = name or role
        if name not in self._made:
            self._made[name] = SURFACES[role](name, **grain)
        return self._made[name]

    def lamp(self, location, power, radius):
        data = bpy.data.lights.new("Lamp", "POINT")
        data.energy, data.color, data.shadow_soft_size = power, c.LAMP, radius
        g.link(bpy.data.objects.new("Lamp", data)).location = location

    def light(self, mood, subject, size):
        """`subject` is where the explanation happens and `size` its rough radius."""
        if mood != "interior":
            raise ValueError(f"the Night Workshop has no light for {mood}")
        self._air(0.10)
        x, y, z = subject
        area = size * size
        self._area("Key", (x - 2.6 * size, y - 3.2 * size, z + 2.4 * size), subject, 1.1 * size, 260 * area, (1.0, 0.80, 0.58))
        self._area("Window", (x + 3.2 * size, y + 1.6 * size, z + 2.4 * size), subject, 1.6 * size, 420 * area, (0.45, 0.60, 1.0))
        # A broad card close to the camera: metal is only as bright as what it reflects.
        card = self._area("Card", (x + 1.0 * size, y - 4.4 * size, z - 0.4 * size), subject, 6.5 * size, 55 * area, (1.0, 0.80, 0.64))
        card.visible_camera = False

    def attention(self):
        """A small warm lamp the runtime aims at whatever matters now. Returns (lamp, offset, power)."""
        lamp = self._area("Attention", (0, 0, 0), (0, 0, 1), 0.35, 0, (1.0, 0.90, 0.74))
        lamp.visible_glossy = False
        return lamp, Vector((-0.9, -2.2, 1.1)), 26.0

    def _air(self, strength):
        world = bpy.data.worlds.new("Air")
        self.scene.world = world
        world.use_nodes = True
        background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
        background.inputs[0].default_value, background.inputs[1].default_value = (*c.INDIGO, 1), strength

    @staticmethod
    def _area(name, location, target, size, power, colour):
        data = bpy.data.lights.new(name, "AREA")
        data.shape, data.size, data.energy, data.color = "DISK", size, power, colour
        obj = g.link(bpy.data.objects.new(name, data))
        obj.location = location
        obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        return obj
