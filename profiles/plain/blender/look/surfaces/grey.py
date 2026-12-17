"""Matt greys, one for each role."""

import bpy

from engine.look import Piece
from engine.shader import Shader

TONES = 7


def make(piece: Piece, darkest: float, lightest: float) -> bpy.types.Material:
    """Give a role a grey of its own."""
    step = sum(piece.role.encode()) % TONES / (TONES - 1)
    tone = darkest + (lightest - darkest) * step
    s = Shader(piece.name)
    base = s.node("ShaderNodeBsdfPrincipled", Base_Color=(tone, tone, tone), Roughness=0.7)
    return s.finish(base.outputs[0])
