"""Light from the air itself."""

import bpy

from engine.shader import Colour


def fill(scene: bpy.types.Scene, colour: Colour, strength: float) -> None:
    """Tint everything a little, from all around."""
    world = bpy.data.worlds.new("Air")
    scene.world = world
    world.use_nodes = True
    background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
    tint, power, *_ = background.inputs
    tint.default_value, power.default_value = (*colour, 1), strength
