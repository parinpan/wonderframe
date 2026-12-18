"""Cloud at night."""

import bpy

from engine.look import Piece
from engine.shader import Shader

# How the pattern is stretched, and how its edges fade, on a sheet from -1 to 1.
STRETCH = (2.6, 1.6, 1.0)
THIN, THICK = 0.30, 0.66


def make(
    piece: Piece, dark: list[float], lit: list[float], strength: float, density: float, pattern: float
) -> bpy.types.Material:
    """Moonlit from behind where it is thick, and the sky shows through where it is thin.

    `density` is how much of it there is. Another `pattern` is another cloud.
    """
    s = Shader(piece.name)
    at = s.position()
    stretched = s.node("ShaderNodeMapping", Vector=at, Scale=STRETCH, Location=(pattern, pattern, 0)).outputs[0]
    body = s.noise(stretched, 2.0, 9, 0.58, 0.5)
    across, up, _ = s.node("ShaderNodeSeparateXYZ", Vector=at).outputs
    square = s.math("POWER", s.math("ABSOLUTE", up), 2.0)
    edges = s.math("ADD", square, s.math("POWER", s.math("ABSOLUTE", across), 4.0))
    within = s.math("POWER", s.math("SUBTRACT", 1.0, edges, clamp=True), 0.6)
    smooth = {"interpolation_type": "SMOOTHSTEP"}
    told = {"Value": s.math("MULTIPLY", body, within), "From_Min": THIN, "From_Max": THICK}
    cover = s.node("ShaderNodeMapRange", smooth, **told).outputs[0]
    glow = s.node("ShaderNodeEmission", Color=s.mix(body, tuple(dark), tuple(lit)), Strength=strength).outputs[0]
    clear = s.node("ShaderNodeBsdfTransparent").outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=s.math("MULTIPLY", cover, density), _1=clear, _2=glow).outputs[0])
