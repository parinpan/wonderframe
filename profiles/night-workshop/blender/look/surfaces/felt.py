"""Felt."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import dim, lift, principled


def make(piece: Piece, colour: Colour, scale: float = 60.0) -> bpy.types.Material:
    """Pressed wool, soft at the edges."""
    s = Shader(piece.name)
    position = s.position()
    tone = s.noise(position, scale * 0.1, 6, 0.6)
    body = s.mix(tone, dim(colour, 0.68), lift(colour, 1.12, 0))
    fibre = s.bump(s.noise(position, scale, 8, 0.75, 1.5), 0.55, 0.012)
    return s.finish(
        principled(
            s,
            Base_Color=body,
            Roughness=0.95,
            Normal=fibre,
            Sheen_Weight=0.6,
            Sheen_Roughness=0.4,
            Sheen_Tint=lift(colour, 1, 0.25),
            Subsurface_Weight=0.12,
            Subsurface_Radius=(0.05, 0.03, 0.02),
        )
    )
