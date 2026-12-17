"""A ball with fur, because fur is what has depended on the order of rendering."""

import math

import bmesh
import bpy

from engine import geometry as g
from engine.look import Wardrobe

RADIUS = 0.5
HAIRS = 3000
HAIR_LENGTH = 0.09
HAIR_SEED = 7


class Ball:
    """Moves only in `pose`."""

    def __init__(self, look: Wardrobe) -> None:
        work, data = bmesh.new(), bpy.data.meshes.new("ball")
        # Not a UV sphere: Blender lists its faces in a new order in every process, and fur follows that order.
        bmesh.ops.create_icosphere(work, subdivisions=4, radius=RADIUS)
        work.to_mesh(data)
        work.free()
        self.ball = g.link(bpy.data.objects.new("ball", data))
        data.materials.append(look.surface("structure"))
        _grow_fur(self.ball)
        self.parts = {"whole": [self.ball]}
        self.marks = {"top": g.empty("top", (0, 0, RADIUS), self.ball)}
        self.moving = [self.ball]
        self.pose(spin=0, hop=0)

    def pose(self, spin: float, hop: float) -> None:
        """Set every control."""
        self.ball.location = (0, 0, RADIUS + 0.4 * hop)
        self.ball.rotation_euler = (0, 0, math.tau * spin)


def build(look: Wardrobe) -> Ball:
    """Make the ball."""
    return Ball(look)


def _grow_fur(thing: bpy.types.Object) -> None:
    thing.modifiers.new("fur", "PARTICLE_SYSTEM")
    system = thing.particle_systems[-1]
    system.seed = HAIR_SEED
    settings = system.settings
    settings.type, settings.count, settings.hair_length = "HAIR", HAIRS, HAIR_LENGTH
    settings.use_advanced_hair = True
    settings.brownian_factor = 0.02
