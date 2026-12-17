"""Families of surface: enamel, felt, metal, walnut and glow.

Everything on screen is made of these. A new subject gets a new colour, not a new family.
"""

import bpy

from engine.shader import Colour, Shader, Socket

from . import palette as c

type Material = bpy.types.Material


def dim(colour: Colour, amount: float) -> Colour:
    """Darken a colour without changing its hue."""
    red, green, blue = colour
    return red * amount, green * amount, blue * amount


def enamel(colour: Colour, name: str, wear: float = 0.25, ripple: float = 0.06, lit: float = 0.0) -> Material:
    """Glaze over metal, worn at the edges.

    `ripple` is how hand-dipped it looks; `lit` lets a small mark hold its colour in shadow.
    """
    s = Shader(name)
    position = s.position()
    mottling = s.noise(position, 9, 5)
    body = s.mix(s.math("MULTIPLY", mottling, 0.55), colour, dim(colour, 0.55))
    edge = s.node("ShaderNodeBevel", {"samples": 6}, Radius=0.012).outputs[0]
    normal = s.node("ShaderNodeNewGeometry").outputs["Normal"]
    facing = s.node("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"}, _0=edge, _1=normal).outputs["Value"]
    worn = s.math("MULTIPLY", s.math("SUBTRACT", 1.0, facing, clamp=True), 5 * wear, clamp=True)
    body = s.mix(worn, body, _lift(colour, 1.5, 0.06))
    glaze = s.bump(s.noise(position, 22, 2), ripple, 0.02)
    return s.finish(
        _principled(
            s,
            Base_Color=body,
            Roughness=0.42,
            Normal=glaze,
            Coat_Weight=0.9,
            Coat_Roughness=0.08,
            Emission_Color=colour,
            Emission_Strength=lit,
        )
    )


def felt(colour: Colour, name: str, scale: float = 60.0) -> Material:
    """Pressed wool, soft at the edges."""
    s = Shader(name)
    position = s.position()
    tone = s.noise(position, scale * 0.1, 6, 0.6)
    body = s.mix(tone, dim(colour, 0.68), _lift(colour, 1.12, 0))
    fibre = s.bump(s.noise(position, scale, 8, 0.75, 1.5), 0.55, 0.012)
    return s.finish(
        _principled(
            s,
            Base_Color=body,
            Roughness=0.95,
            Normal=fibre,
            Sheen_Weight=0.6,
            Sheen_Roughness=0.4,
            Sheen_Tint=_lift(colour, 1, 0.25),
            Subsurface_Weight=0.12,
            Subsurface_Radius=(0.05, 0.03, 0.02),
        )
    )


def metal(colour: Colour, name: str, polish: float) -> Material:
    """Brushed and a little tarnished, darker where things meet."""
    s = Shader(name)
    position = s.position()
    stretched = s.node("ShaderNodeMapping", Vector=position, Scale=(4, 4, 160)).outputs[0]
    grain = s.noise(stretched, 3, 4)
    cavity = s.node("ShaderNodeAmbientOcclusion", {"samples": 8}, Distance=0.06).outputs["AO"]
    tone = s.mix(cavity, dim(colour, 0.22), colour)
    patina = s.mix(s.math("MULTIPLY", s.noise(position, 7, 6), 0.4), tone, dim(colour, 0.5))
    rough = s.node("ShaderNodeMapRange", Value=grain, To_Min=polish * 0.6, To_Max=polish * 1.5).outputs[0]
    brushed = s.bump(grain, 0.05, 0.01)
    return s.finish(_principled(s, Base_Color=patina, Metallic=1.0, Roughness=rough, Normal=brushed))


def walnut(name: str, scale: float = 1.0, along: str = "Z") -> Material:
    """Oiled timber. `along` is the axis the grain runs on."""
    s = Shader(name)
    stretch = tuple(scale * (0.07 if axis == along else 1.0) for axis in "XYZ")
    offset = (_offset_of(name), 0, 0)
    position = s.node("ShaderNodeMapping", Vector=s.position(), Scale=stretch, Location=offset).outputs[0]
    drift = s.node("ShaderNodeTexNoise", Vector=position, Scale=2.2, Detail=4.0).outputs["Color"]
    warped = s.node("ShaderNodeVectorMath", {"operation": "ADD"}, _0=position, _1=drift).outputs[0]
    rings = s.node("ShaderNodeTexWave", {"wave_type": "RINGS"}, Vector=warped, Scale=5.5, Distortion=1.6, Detail=5.0)
    pores = s.noise(position, 38, 6, 0.7)
    colour = s.mix(rings.outputs["Fac"], dim(c.WALNUT, 0.72), dim(c.WALNUT, 1.35))
    colour = s.mix(s.math("MULTIPLY", pores, 0.6), colour, dim(c.WALNUT, 0.45))
    relief = s.bump(pores, 0.12, 0.006)
    return s.finish(
        _principled(s, Base_Color=colour, Roughness=0.45, Coat_Weight=0.3, Coat_Roughness=0.25, Normal=relief)
    )


def glow(colour: Colour, name: str, strength: float) -> Material:
    """Light itself: a flame or a filament."""
    s = Shader(name)
    return s.finish(s.node("ShaderNodeEmission", Color=colour, Strength=strength).outputs[0])


def _principled(s: Shader, **inputs: float | tuple[float, ...] | Socket) -> Socket:
    return s.node("ShaderNodeBsdfPrincipled", **inputs).outputs[0]


def _lift(colour: Colour, gain: float, add: float) -> Colour:
    red, green, blue = (min(1.0, channel * gain + add) for channel in colour)
    return red, green, blue


def _offset_of(name: str) -> float:
    """Pick a stable shift, so two boards never share a grain."""
    return sum(ord(letter) * (k + 1) for k, letter in enumerate(name)) % 97 * 0.31
