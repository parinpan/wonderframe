"""Glass bead."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import principled


def make(piece: Piece, colour: Colour) -> bpy.types.Material:
    """Polished glass, which catches whatever it faces."""
    s = Shader(piece.name)
    polish = {"Roughness": 0.04, "Coat_Weight": 1.0, "Coat_Roughness": 0.02, "Specular_IOR_Level": 0.8}
    return s.finish(principled(s, Base_Color=colour, **polish))
