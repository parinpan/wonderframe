"""A halo."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader


def make(piece: Piece, colour: Colour, strength: float) -> bpy.types.Material:
    """Light caught in damp air: brightest at the rim of what shines, and gone at the edge of the disc it is on."""
    s = Shader(piece.name)
    reach = s.node("ShaderNodeVectorMath", {"operation": "LENGTH"}, _0=s.position()).outputs["Value"]
    stops = [(0.0, 1.0), (0.30, 1.0), (0.42, 0.42), (0.65, 0.10), (1.0, 0.0)]
    fall = s.ramp(reach, [(place, (amount, amount, amount)) for place, amount in stops])
    glow = s.node("ShaderNodeEmission", Color=colour, Strength=s.math("MULTIPLY", fall, strength)).outputs[0]
    clear = s.node("ShaderNodeBsdfTransparent").outputs[0]
    return s.finish(s.node("ShaderNodeAddShader", _0=glow, _1=clear).outputs[0])
