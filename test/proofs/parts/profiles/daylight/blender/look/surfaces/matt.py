"""Nothing that shines."""

import bpy

from engine.look import Piece
from engine.shader import Shader


def make(piece: Piece, tone: float) -> bpy.types.Material:
    """Make a role grey."""
    s = Shader(piece.name)
    return s.finish(s.node("ShaderNodeBsdfPrincipled", Base_Color=(tone, tone, tone), Roughness=0.8).outputs[0])
