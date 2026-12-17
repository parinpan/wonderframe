"""Walnut."""

import bpy

from engine.look import Piece
from engine.shader import Colour, Shader

from ..paint import dim, principled


def make(piece: Piece, colour: Colour, scale: float = 1.0) -> bpy.types.Material:
    """Oiled timber. Its grain runs upwards, unless the piece says otherwise."""
    s = Shader(piece.name)
    stretch = tuple(scale * (0.07 if axis == (piece.along or "Z") else 1.0) for axis in "XYZ")
    offset = (_offset_of(piece.name), 0, 0)
    position = s.node("ShaderNodeMapping", Vector=s.position(), Scale=stretch, Location=offset).outputs[0]
    drift = s.node("ShaderNodeTexNoise", Vector=position, Scale=2.2, Detail=4.0).outputs["Color"]
    warped = s.node("ShaderNodeVectorMath", {"operation": "ADD"}, _0=position, _1=drift).outputs[0]
    rings = s.node("ShaderNodeTexWave", {"wave_type": "RINGS"}, Vector=warped, Scale=5.5, Distortion=1.6, Detail=5.0)
    pores = s.noise(position, 38, 6, 0.7)
    body = s.mix(rings.outputs["Fac"], dim(colour, 0.72), dim(colour, 1.35))
    body = s.mix(s.math("MULTIPLY", pores, 0.6), body, dim(colour, 0.45))
    relief = s.bump(pores, 0.12, 0.006)
    return s.finish(principled(s, Base_Color=body, Roughness=0.45, Coat_Weight=0.3, Coat_Roughness=0.25, Normal=relief))


def _offset_of(name: str) -> float:
    """Pick a stable shift, so two boards never share a grain."""
    return sum(ord(letter) * (k + 1) for k, letter in enumerate(name)) % 97 * 0.31
