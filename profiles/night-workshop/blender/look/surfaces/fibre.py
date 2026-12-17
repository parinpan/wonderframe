"""Fibre."""

import bpy

from engine.look import Piece, Told
from engine.shader import Shader

from ..paint import dim, lift


def make(piece: Piece, root: Told, tip: Told) -> bpy.types.Material:
    """Wool, moss or grass, which lets some light through. It changes colour from root to tip."""
    s, root, tip = Shader(piece.name), lift(root["colour"], 1, 0), lift(tip["colour"], 1, 0)
    info = s.node("ShaderNodeHairInfo").outputs
    along = s.mix(info["Intercept"], root, tip)
    # No two are quite alike.
    varied = s.mix(s.math("MULTIPLY", info["Random"], 0.35), along, dim(root, 0.45))
    returned = s.node("ShaderNodeBsdfDiffuse", Color=varied).outputs[0]
    through = s.node("ShaderNodeBsdfTranslucent", Color=varied).outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=0.35, _1=returned, _2=through).outputs[0])
