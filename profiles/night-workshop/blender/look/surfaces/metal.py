"""Metal."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import dim, principled


def make(piece: Piece, colour: Colour, polish: float) -> bpy.types.Material:
    """Brushed and a little tarnished, darker where things meet."""
    s = Shader(piece.name)
    position = s.position()
    stretched = s.node("ShaderNodeMapping", Vector=position, Scale=(4, 4, 160)).outputs[0]
    grain = s.noise(stretched, 3, 4, 0.5)
    cavity = s.node("ShaderNodeAmbientOcclusion", {"samples": 8}, Distance=0.06).outputs["AO"]
    tone = s.mix(cavity, dim(colour, 0.22), colour)
    patina = s.mix(s.math("MULTIPLY", s.noise(position, 7, 6, 0.5), 0.4), tone, dim(colour, 0.5))
    rough = s.node("ShaderNodeMapRange", Value=grain, To_Min=polish * 0.6, To_Max=polish * 1.5).outputs[0]
    brushed = s.bump(grain, 0.05, 0.01)
    return s.finish(principled(s, Base_Color=patina, Metallic=1.0, Roughness=rough, Normal=brushed))
