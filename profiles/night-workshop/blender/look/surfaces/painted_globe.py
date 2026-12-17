"""A globe of the world, with enamel for its seas and felt for its land."""

import bpy

from engine.look import Piece, Told
from engine.shader import Colour, Shader, Socket

from ..paint import dim, principled


def make(piece: Piece, sea: Told, shore: Told, land: Told, sand: Told, ice: Told) -> bpy.types.Material:
    """Paint it by `height`, `shallows`, `ice` and `dryness`. `land` and `sand` each have a `low` and a `high`."""
    s = Shader(piece.name)
    given = {name: field.socket(s) for name, field in piece.gives.items()}
    is_land = _eased(s, given["height"], 0.2, 0.4)
    ground = s.mix(_dry(s, given["dryness"]), _meadow(s, land), _sand(s, sand))
    water = _sea(s, given["shallows"], sea["colour"], shore["colour"])
    field = _felt(s, s.mix(given["ice"], ground, ice["colour"]))
    return s.finish(s.node("ShaderNodeMixShader", Fac=is_land, _1=water, _2=field).outputs[0])


def _eased(s: Shader, value: Socket, low: float, high: float) -> Socket:
    smooth = {"interpolation_type": "SMOOTHSTEP"}
    return s.node("ShaderNodeMapRange", smooth, Value=value, From_Min=low, From_Max=high).outputs[0]


def _weave(s: Shader) -> Socket:
    return s.once("weave", lambda: s.noise(s.position(), 26, 8, 0.72, 0.8))


def _sea(s: Shader, shallows: Socket, deep: Colour, shore: Colour) -> Socket:
    swirl = s.noise(s.position(), 1.1, 5, 0.6, 1.2)
    water = s.mix(s.math("POWER", shallows, 1.6), s.mix(swirl, dim(deep, 0.35), deep), shore)
    return principled(
        s,
        Base_Color=water,
        Roughness=0.5,
        Specular_IOR_Level=0.35,
        Coat_Weight=0.35,
        Coat_Roughness=0.22,
        Normal=s.bump(s.noise(s.position(), 9, 3, 0.5), 0.08, 0.03),
    )


def _meadow(s: Shader, land: Told) -> Socket:
    low, high = land["low"]["colour"], land["high"]["colour"]
    grown = s.mix(s.noise(s.position(), 1.7, 6, 0.65), low, high)
    return s.mix(s.math("MULTIPLY", _weave(s), 0.7), grown, dim(high, 1.45))


def _dry(s: Shader, dryness: Socket) -> Socket:
    """Tear the edges of dry land, which are only known broadly."""
    torn = s.math("MULTIPLY", s.math("SUBTRACT", s.noise(s.position(), 2.4, 8, 0.7), 0.5), 0.7)
    return _eased(s, s.math("ADD", dryness, torn), 0.25, 0.75)


def _sand(s: Shader, sand: Told) -> Socket:
    return s.mix(s.noise(s.position(), 5, 6, 0.6), sand["low"]["colour"], sand["high"]["colour"])


def _felt(s: Shader, ground: Socket) -> Socket:
    return principled(
        s,
        Base_Color=ground,
        Roughness=0.95,
        Normal=s.bump(_weave(s), 0.8, 0.05),
        Sheen_Weight=0.5,
        Sheen_Tint=(0.8, 0.9, 0.6),
    )
