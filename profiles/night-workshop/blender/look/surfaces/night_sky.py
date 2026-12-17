"""A sky at night, seen from the ground."""

import bpy

from engine.look import Piece, Told
from engine.shader import Shader


def make(piece: Piece, heights: list[Told], strength: float) -> bpy.types.Material:
    """Washed pale at the horizon and deep above. Each of `heights` has a `colour`, and how high `at` it is."""
    s = Shader(piece.name)
    towards = s.node("ShaderNodeVectorMath", {"operation": "NORMALIZE"}, _0=s.position()).outputs[0]
    up = s.node("ShaderNodeSeparateXYZ", Vector=towards).outputs[2]
    colour = s.ramp(up, [(height["at"], height["colour"]) for height in heights])
    return s.finish(s.node("ShaderNodeEmission", Color=colour, Strength=strength).outputs[0])
