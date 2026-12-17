"""Stone."""

import bpy

from engine.look import Piece, Told
from engine.shader import Shader

from ..paint import principled


def make(piece: Piece, low: Told, high: Told, lichen: Told) -> bpy.types.Material:
    """Field stone, speckled, with lichen on whatever faces up."""
    s = Shader(piece.name)
    speckle = s.noise(s.position(), 14, 10, 0.75)
    base = s.mix(speckle, low["colour"], high["colour"])
    up = s.node("ShaderNodeSeparateXYZ", Vector=s.node("ShaderNodeNewGeometry").outputs["Normal"]).outputs[2]
    grown = s.math("ADD", up, s.math("MULTIPLY", s.noise(s.position(), 3, 8, 0.7), 1.2))
    cover = s.node("ShaderNodeMapRange", Value=grown, From_Min=1.15, From_Max=1.45).outputs[0]
    body = s.mix(cover, base, lichen["colour"])
    return s.finish(principled(s, Base_Color=body, Roughness=0.9, Normal=s.bump(speckle, 0.6, 0.08)))
