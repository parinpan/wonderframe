"""Leather."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import dim, lift, principled


def make(piece: Piece, colour: Colour) -> bpy.types.Material:
    """Worn pale where it creases."""
    s = Shader(piece.name)
    pores = s.node("ShaderNodeTexVoronoi", Vector=s.position(), Scale=90.0).outputs["Distance"]
    tone = s.mix(s.noise(s.position(), 8, 5, 0.5), dim(colour, 0.7), lift(colour, 1.9, 0))
    return s.finish(principled(s, Base_Color=tone, Roughness=0.5, Normal=s.bump(pores, 0.25, 0.006), Coat_Weight=0.15))
