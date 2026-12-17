"""Weather, seen from far above."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import principled


def make(piece: Piece, colour: Colour, cover: float, drift: float) -> bpy.types.Material:
    """Clouds torn along the winds, which cast real shadows. `drift` moves them on to other weather."""
    s = Shader(piece.name)
    winds = {"Location": (drift, 0, 0), "Scale": (0.3, 0.3, 0.48)}
    density = s.noise(s.node("ShaderNodeMapping", Vector=s.position(), **winds).outputs[0], 1.5, 12, 0.6, 0.55)
    edges = {"From_Min": 1 - cover, "From_Max": 1 - cover + 0.16}
    cloud = s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHSTEP"}, Value=density, **edges).outputs[0]
    body = principled(
        s,
        Base_Color=colour,
        Roughness=1.0,
        Subsurface_Weight=0.4,
        Subsurface_Radius=(0.3, 0.3, 0.35),
        Normal=s.bump(density, 1.0, 0.7),
    )
    clear = s.node("ShaderNodeBsdfTransparent").outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=s.math("MULTIPLY", cloud, 0.94), _1=clear, _2=body).outputs[0])
