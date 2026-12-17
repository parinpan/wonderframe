"""Air."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader


def make(piece: Piece, colour: Colour, strength: float) -> bpy.types.Material:
    """A thin shell that glows at its edge, and only where the sun is."""
    s = Shader(piece.name)
    facing = s.node("ShaderNodeLayerWeight", Blend=0.5).outputs["Facing"]
    stops = [(0.0, 0.0), (0.55, 0.04), (0.86, 0.75), (0.97, 0.12), (1.0, 0.0)]
    edge = s.ramp(facing, [(place, (amount, amount, amount)) for place, amount in stops])
    scattered = s.node("ShaderNodeBsdfTranslucent", Color=colour).outputs[0]
    returned = s.node("ShaderNodeBsdfDiffuse", Color=colour).outputs[0]
    lit = s.node("ShaderNodeAddShader", _0=scattered, _1=returned).outputs[0]
    share = s.math("MULTIPLY", edge, strength, clamp=True)
    clear = s.node("ShaderNodeBsdfTransparent").outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=share, _1=clear, _2=lit).outputs[0])
