"""Families of surface: enamel, felt, metal, walnut and glow.

Everything on screen is made of these. A new subject gets a new colour, not a new family.
"""

from engine.shader import Shader

from . import palette as c


def hash_of(name):
    """A stable offset, so two boards never share a grain."""
    return sum(ord(letter) * (k + 1) for k, letter in enumerate(name)) % 97 * 0.31


def _principled(s, **inputs):
    return s.node("ShaderNodeBsdfPrincipled", **inputs).outputs[0]


def enamel(colour, name="enamel", wear=0.25, ripple=0.06, lit=0.0):
    """`ripple` is how hand-dipped the glaze looks; `lit` lets a small mark hold its colour in shadow."""
    s = Shader(name)
    p = s.coords()
    mottling = s.noise(p, 9, 5)
    body = s.mix(s.math("MULTIPLY", mottling, 0.55), colour, tuple(v * 0.55 for v in colour))
    edge = s.node("ShaderNodeBevel", {"samples": 6}, Radius=0.012).outputs[0]
    facing = s.node("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"}, _0=edge, _1=s.node("ShaderNodeNewGeometry").outputs["Normal"]).outputs["Value"]
    worn = s.math("MULTIPLY", s.math("SUBTRACT", 1.0, facing, True), 5 * wear, True)
    body = s.mix(worn, body, tuple(min(1.0, v * 1.5 + 0.06) for v in colour))
    glaze = s.bump(s.noise(p, 22, 2), ripple, 0.02)
    return s.finish(_principled(s, Base_Color=body, Roughness=0.42, Normal=glaze, Coat_Weight=0.9, Coat_Roughness=0.08, Emission_Color=colour, Emission_Strength=lit))


def felt(colour, name="felt", scale=60.0, blush=None, skinned=False, sheen=0.6):
    """`blush` is an optional (colour, [centres], radius) tint in object space.
    Set `skinned` on bending parts, so the wool travels with the cloth."""
    s = Shader(name)
    p = s.coords("Generated" if skinned else "Object")
    tone = s.noise(p, scale * 0.1, 6, 0.6)
    body = s.mix(tone, tuple(v * 0.68 for v in colour), tuple(min(1.0, v * 1.12) for v in colour))
    if blush:
        tint, centres, radius = blush
        for centre in centres:
            distance = s.node("ShaderNodeVectorMath", {"operation": "DISTANCE"}, _0=p, _1=centre).outputs["Value"]
            body = s.mix(s.math("MULTIPLY", s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHERSTEP"}, Value=distance, From_Min=radius, From_Max=radius * 0.2).outputs[0], 0.6), body, tint)
    fibre = s.bump(s.noise(p, scale, 8, 0.75, 1.5), 0.55, 0.012)
    return s.finish(_principled(s, Base_Color=body, Roughness=0.95, Normal=fibre, Sheen_Weight=sheen, Sheen_Roughness=0.4, Sheen_Tint=tuple(min(1.0, v + 0.25) for v in colour), Subsurface_Weight=0.12, Subsurface_Radius=(0.05, 0.03, 0.02)))


def fibre(root, tip, name="fibre"):
    s = Shader(name)
    info = s.node("ShaderNodeHairInfo")
    along = s.mix(info.outputs["Intercept"], root, tip)
    varied = s.mix(s.math("MULTIPLY", info.outputs["Random"], 0.35), along, tuple(v * 0.45 for v in root))
    diffuse = s.node("ShaderNodeBsdfDiffuse", Color=varied).outputs[0]
    through = s.node("ShaderNodeBsdfTranslucent", Color=varied).outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=0.35, _1=diffuse, _2=through).outputs[0])


def metal(colour=c.BRASS, name="brass", polish=0.3):
    s = Shader(name)
    p = s.coords()
    stretched = s.node("ShaderNodeMapping", Vector=p, Scale=(4, 4, 160)).outputs[0]
    grain = s.noise(stretched, 3, 4)
    cavity = s.node("ShaderNodeAmbientOcclusion", {"samples": 8}, Distance=0.06).outputs["AO"]
    tone = s.mix(cavity, tuple(v * 0.22 for v in colour), colour)
    patina = s.mix(s.math("MULTIPLY", s.noise(p, 7, 6), 0.4), tone, tuple(v * 0.5 for v in colour))
    rough = s.node("ShaderNodeMapRange", Value=grain, To_Min=polish * 0.6, To_Max=polish * 1.5).outputs[0]
    return s.finish(_principled(s, Base_Color=patina, Metallic=1.0, Roughness=rough, Normal=s.bump(grain, 0.05, 0.01)))


def walnut(name="walnut", scale=1.0, along="Z"):
    s = Shader(name)
    p = s.node("ShaderNodeMapping", Vector=s.coords(), Scale=tuple(scale * (0.07 if axis == along else 1.0) for axis in "XYZ"), Location=(hash_of(name), 0, 0)).outputs[0]
    warp = s.node("ShaderNodeVectorMath", {"operation": "ADD"}, _0=p, _1=s.node("ShaderNodeTexNoise", Vector=p, Scale=2.2, Detail=4.0).outputs["Color"]).outputs[0]
    rings = s.node("ShaderNodeTexWave", {"wave_type": "RINGS"}, Vector=warp, Scale=5.5, Distortion=1.6, Detail=5.0).outputs["Fac"]
    pores = s.noise(p, 38, 6, 0.7)
    colour = s.mix(rings, tuple(v * 0.72 for v in c.WALNUT), tuple(v * 1.35 for v in c.WALNUT))
    colour = s.mix(s.math("MULTIPLY", pores, 0.6), colour, tuple(v * 0.45 for v in c.WALNUT))
    return s.finish(_principled(s, Base_Color=colour, Roughness=0.45, Coat_Weight=0.3, Coat_Roughness=0.25, Normal=s.bump(pores, 0.12, 0.006)))


def glow(colour=c.LAMP, strength=12.0, name="glow"):
    s = Shader(name)
    return s.finish(s.node("ShaderNodeEmission", Color=colour, Strength=strength).outputs[0])
