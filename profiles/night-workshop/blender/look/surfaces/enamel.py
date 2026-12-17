"""Enamel."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import dim, lift, principled


def make(
    piece: Piece, colour: Colour, wear: float = 0.25, ripple: float = 0.06, lit: float = 0.0
) -> bpy.types.Material:
    """Glaze over metal, worn at the edges.

    `ripple` is how hand-dipped it looks; `lit` lets a small mark hold its colour in shadow.
    """
    s = Shader(piece.name)
    position = s.position()
    mottling = s.noise(position, 9, 5, 0.5)
    body = s.mix(s.math("MULTIPLY", mottling, 0.55), colour, dim(colour, 0.55))
    edge = s.node("ShaderNodeBevel", {"samples": 6}, Radius=0.012).outputs[0]
    normal = s.node("ShaderNodeNewGeometry").outputs["Normal"]
    facing = s.node("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"}, _0=edge, _1=normal).outputs["Value"]
    worn = s.math("MULTIPLY", s.math("SUBTRACT", 1.0, facing, clamp=True), 5 * wear, clamp=True)
    body = s.mix(worn, body, lift(colour, 1.5, 0.06))
    glaze = s.bump(s.noise(position, 22, 2, 0.5), ripple, 0.02)
    return s.finish(
        principled(
            s,
            Base_Color=body,
            Roughness=0.42,
            Normal=glaze,
            Coat_Weight=0.9,
            Coat_Roughness=0.08,
            Emission_Color=colour,
            Emission_Strength=lit,
        )
    )
