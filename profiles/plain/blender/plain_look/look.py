"""One matt surface for every role, told apart only by tone."""

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.look import Framing, Grade
from engine.shader import Shader

SKY = (0.86, 0.92, 1.0)
SUN_ANGLE = 0.4  # radians, so shadows are soft
TONES = 7
DARKEST, LIGHTEST = 0.12, 0.72


class _NoGuide:
    """Nothing points at the subject."""

    def key(self, frame: int, look_at: Vector) -> None:
        """Do nothing."""


class PlainLook:
    """Takes any role and any mood, so every film can be looked at plainly."""

    framings = {  # noqa: RUF012  read only
        "wide": Framing(around=0, above=8, focal=50, fstop=16, fill=0.9),
        "hero": Framing(around=0, above=6, focal=50, fstop=16, fill=1.2),
        "explain": Framing(around=0, above=6, focal=60, fstop=16, fill=0.9),
        "detail": Framing(around=10, above=8, focal=70, fstop=16, fill=0.95),
    }
    grade = Grade(
        view_transform="AgX", contrast="None", shutter=0.0, bloom_strength=0.0, bloom_size=0.0, bloom_threshold=1.0
    )
    aperture_blades = 0
    creep = 0.0

    def __init__(self, scene: bpy.types.Scene) -> None:
        self.scene = scene
        self._made: dict[str, bpy.types.Material] = {}

    def surface(self, role: str, name: str | None = None, **_grain: str) -> bpy.types.Material:
        """Give a role its own grey."""
        name = name or role
        if name not in self._made:
            step = sum(role.encode()) % TONES / (TONES - 1)
            tone = DARKEST + (LIGHTEST - DARKEST) * step
            s = Shader(name)
            base = s.node("ShaderNodeBsdfPrincipled", Base_Color=(tone, tone, tone), Roughness=0.7)
            self._made[name] = s.finish(base.outputs[0])
        return self._made[name]

    def lamp(self, location: tuple[float, float, float], power: float, radius: float) -> None:
        """Leave it out: daylight is enough."""

    def light(self, mood: str, subject: Vector, size: float) -> None:
        """Open sky with a soft sun over the viewer's shoulder."""
        world = bpy.data.worlds.new("Sky")
        self.scene.world = world
        world.use_nodes = True
        background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
        colour, power, *_ = background.inputs
        colour.default_value, power.default_value = (*SKY, 1), 0.9
        data = bpy.data.lights.new("Sun", "SUN")
        data.energy, data.angle = 2.5, SUN_ANGLE
        sun = g.link(bpy.data.objects.new("Sun", data))
        sun.rotation_euler = Vector((0.5, 1.0, -1.1)).to_track_quat("-Z", "Y").to_euler()

    def attention(self) -> _NoGuide:
        """Let the camera do the pointing."""
        return _NoGuide()
