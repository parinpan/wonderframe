"""An invented look for the proofs: grey things in soft daylight, with motion blur."""

import bpy
from mathutils import Vector

from engine import geometry as g
from engine.look import Framing, Grade
from engine.shader import Shader

TONES = {"table-top": 0.25, "soft-coat": 0.6}


class _NoGuide:
    """Nothing points at the subject."""

    def key(self, frame: int, look_at: Vector) -> None:
        """Do nothing."""


class Look:
    """Only what the stage asks for."""

    framings = {  # noqa: RUF012  read only
        "near": Framing(around=20, above=20, focal=60, fstop=8, fill=0.8),
        "far": Framing(around=-20, above=30, focal=50, fstop=8, fill=0.4),
    }
    grade = Grade("AgX", "None", shutter=0.5, bloom_strength=0.0, bloom_size=0.0, bloom_threshold=1.0)
    aperture_blades = 6
    creep = 0.02

    def __init__(self, scene: bpy.types.Scene) -> None:
        self.scene = scene

    def surface(self, role: str, name: str | None = None, **_grain: str) -> bpy.types.Material:
        """Make a role grey. An unknown role is an error."""
        tone = TONES[role]
        s = Shader(name or role)
        return s.finish(s.node("ShaderNodeBsdfPrincipled", Base_Color=(tone, tone, tone), Roughness=0.8).outputs[0])

    def lamp(self, location: tuple[float, float, float], power: float, radius: float) -> None:
        """Leave it out."""

    def light(self, mood: str, subject: Vector, size: float) -> None:
        """Shine one soft sun in an open sky."""
        world = bpy.data.worlds.new("Sky")
        self.scene.world = world
        world.use_nodes = True
        data = bpy.data.lights.new("Sun", "SUN")
        data.energy, data.angle = 3, 0.3
        sun = g.link(bpy.data.objects.new("Sun", data))
        sun.rotation_euler = Vector((0.5, 1.0, -1.1)).to_track_quat("-Z", "Y").to_euler()

    def attention(self) -> _NoGuide:
        """Draw no guide."""
        return _NoGuide()
