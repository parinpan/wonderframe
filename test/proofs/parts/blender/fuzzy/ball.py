"""A ball with fur, because fur is what has depended on the order of rendering."""

import math

import bmesh
import bpy

from engine import geometry as g
from engine.contract import Contract, Driver, resource
from engine.look import Look

RADIUS = 0.5
HAIRS = 3000
HAIR_LENGTH = 0.09
HAIR_SEED = 7


@resource(
    Contract(
        id="thing.ball",
        version="1.0.0",
        summary="A furry ball that spins and hops.",
        tags=("invented",),
        anchors={"whole": "the ball"},
        drivers={
            "spin": Driver("once around", {"home": 0, "around": 1}, "home", seconds=0.4, ease="cruise", mix="add"),
            "hop": Driver("off the table", {"down": 0, "up": 1}, "down", seconds=0.3, ease="snap"),
        },
        slots={"coat": "structure"},
    )
)
class Ball:
    """Moves only in `pose`."""

    def __init__(self, look: Look) -> None:
        work, data = bmesh.new(), bpy.data.meshes.new("ball")
        # Not a UV sphere: Blender lists its faces in a new order in every process, and fur follows that order.
        bmesh.ops.create_icosphere(work, subdivisions=4, radius=RADIUS)
        work.to_mesh(data)
        work.free()
        self.ball = g.link(bpy.data.objects.new("ball", data))
        data.materials.append(look.surface("structure"))
        _grow_fur(self.ball)
        self.anchors = {"whole": [self.ball]}
        self.moving = [self.ball]
        self.pose(spin=0, hop=0)

    def pose(self, spin: float, hop: float) -> None:
        """Set every control."""
        self.ball.location = (0, 0, RADIUS + 0.4 * hop)
        self.ball.rotation_euler = (0, 0, math.tau * spin)


def _grow_fur(thing: bpy.types.Object) -> None:
    thing.modifiers.new("fur", "PARTICLE_SYSTEM")
    system = thing.particle_systems[-1]
    system.seed = HAIR_SEED
    settings = system.settings
    settings.type, settings.count, settings.hair_length = "HAIR", HAIRS, HAIR_LENGTH
    settings.use_advanced_hair = True
    settings.brownian_factor = 0.02
