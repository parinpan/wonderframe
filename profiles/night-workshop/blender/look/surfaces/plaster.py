"""Plaster."""

import bpy

from engine.look import Piece, Told
from engine.shader import Shader

from ..paint import dim, principled


def make(piece: Piece, light: Told, dark: Told) -> bpy.types.Material:
    """Cast and tinted by hand. It paints by `brightness`, and cuts finer relief than the shape has by `height`."""
    s, light, dark = Shader(piece.name), light["colour"], dark["colour"]
    brightness, height = (piece.gives[name].socket(s) for name in ("brightness", "height"))
    stops = [(0.24, dim(dark, 0.5)), (0.45, dim(dark, 0.85)), (0.64, dim(light, 0.82)), (0.84, light)]
    tone = s.ramp(brightness, stops)
    # Pigment settles in hollows, as it does on a globe that was washed and wiped.
    hollow = s.node("ShaderNodeAmbientOcclusion", {"samples": 8}, Distance=0.05).outputs["AO"]
    tone = s.mix(hollow, dim(dark, 0.35), tone)
    grain = s.bump(s.noise(s.position(), 70, 8, 0.7), 0.10, 0.006, over=s.bump(height, 0.6, 1.1))
    return s.finish(
        principled(s, Base_Color=tone, Roughness=0.88, Normal=grain, Diffuse_Roughness=0.6, Sheen_Weight=0.08)
    )
