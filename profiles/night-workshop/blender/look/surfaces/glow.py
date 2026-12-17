"""Glow."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader


def make(piece: Piece, colour: Colour, strength: float) -> bpy.types.Material:
    """Light itself: a flame or a filament."""
    s = Shader(piece.name)
    return s.finish(s.node("ShaderNodeEmission", Color=colour, Strength=strength).outputs[0])
