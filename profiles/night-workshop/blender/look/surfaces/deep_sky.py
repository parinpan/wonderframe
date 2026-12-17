"""A sky in space."""

import bpy

from engine.look import Piece, Told
from engine.shader import Shader

# Across the band, which lies at a slant.
ACROSS = (0.80, 0.10, 0.59)


def make(piece: Piece, dark: Told, dust: Told) -> bpy.types.Material:
    """Nearly black, with a faint ragged band of dust, so that the dark still has depth."""
    s = Shader(piece.name)
    towards = s.node("ShaderNodeVectorMath", {"operation": "NORMALIZE"}, _0=s.position()).outputs[0]
    across = s.node("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"}, _0=towards, _1=ACROSS).outputs["Value"]
    torn = s.math("MULTIPLY", s.math("SUBTRACT", s.noise(towards, 5, 9, 0.62), 0.5), 0.34)
    stops = [(0.0, (1.0, 1.0, 1.0)), (0.10, (0.45, 0.45, 0.45)), (0.26, (0.0, 0.0, 0.0))]
    band = s.ramp(s.math("ABSOLUTE", s.math("ADD", across, torn)), stops)
    amount = s.math("MULTIPLY", band, s.noise(towards, 11, 9, 0.66))
    colour = s.mix(amount, dark["colour"], dust["colour"])
    return s.finish(s.node("ShaderNodeEmission", Color=colour).outputs[0])
