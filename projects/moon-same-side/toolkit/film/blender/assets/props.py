"""Objects Pip's world is furnished with."""

import math
import random

import bpy
import numpy as np
from mathutils import Matrix

from kit import geometry as g
from kit import light
from kit import materials as m
from kit import palette as c
from kit.resource import resource


@resource("prop.lantern", "prop", "1.0.0", "Brass storm lantern with a live flame that lights the scene.", ["light", "night", "warm"])
def lantern(location=(0, 0, 0), size=1.0, power=5.0, parent=None):
    root = g.empty("Lantern", location, parent)
    root.scale = (size,) * 3
    brass = m.brass("lantern-brass", 0.35)
    g.lathe("LanternBase", [(0, 0), (0.075, 0), (0.08, 0.012), (0.075, 0.03), (0.05, 0.04), (0.05, 0.055), (0, 0.055)], brass, root, bevel=0.006)
    g.lathe("LanternCap", [(0, 0.20), (0.058, 0.20), (0.062, 0.212), (0.035, 0.24), (0.03, 0.262), (0.018, 0.275), (0, 0.28)], brass, root, bevel=0.006)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        path = [(r * math.cos(a), r * math.sin(a), z) for r, z in ((0.052, 0.05), (0.062, 0.09), (0.064, 0.13), (0.056, 0.205))]
        g.tube(f"LanternRib{k}", path, 0.0035, brass, root)
    handle = [(0.062 * math.cos(a), 0, 0.235 + 0.095 * math.sin(a)) for a in np.linspace(0, math.pi, 11)]
    g.tube("LanternHandle", handle, 0.0035, brass, root)
    flame = g.lathe("LanternFlame", [(0, 0.07), (0.012, 0.078), (0.017, 0.098), (0.011, 0.128), (0.003, 0.152), (0, 0.156)], m.glow((1.0, 0.45, 0.12), 26, "flame"), root, sides=24, bevel=0.008)
    flame.visible_shadow = False
    lamp = light.point("LanternLight", (0, 0, 0.11), power, c.LAMP, 0.03, root)
    return root, lamp


@resource("prop.stone", "prop", "1.0.0", "Weathered field stone; every seed is a different one.", ["nature", "ground"])
def stone(location=(0, 0, 0), size=0.1, seed=1):
    random.seed(seed)
    from mathutils import Vector, noise

    obj = g.superellipsoid("Stone", (1.2, 0.9, 0.62), _stone_material(), power=2.7, columns=56, rows=28)
    for v in obj.data.vertices:
        p = v.co * 1.1 + Vector((seed * 3.1, 0, 0))
        v.co += v.co.normalized() * (0.28 * noise.noise(p) + 0.07 * noise.noise(p * 3.2))
    obj.location, obj.scale = location, (size,) * 3
    obj.rotation_euler = (random.uniform(-0.2, 0.2), random.uniform(-0.2, 0.2), random.uniform(0, 6))
    return obj


def _stone_material():
    found = bpy.data.materials.get("stone")
    if found:
        return found
    from kit.shader import Shader

    s = Shader("stone")
    p = s.coords()
    speckle = s.noise(p, 14, 10, 0.75)
    base = s.mix(speckle, (0.10, 0.11, 0.15), (0.34, 0.34, 0.38))
    up = s.node("ShaderNodeSeparateXYZ", Vector=s.node("ShaderNodeNewGeometry").outputs["Normal"]).outputs[2]
    lichen = s.node("ShaderNodeMapRange", Value=s.math("ADD", up, s.math("MULTIPLY", s.noise(p, 3, 8, 0.7), 1.2)), From_Min=1.15, From_Max=1.45).outputs[0]
    colour = s.mix(lichen, base, tuple(v * 0.9 for v in c.MOSS))
    return s.finish(s.node("ShaderNodeBsdfPrincipled", Base_Color=colour, Roughness=0.9, Normal=s.bump(speckle, 0.6, 0.08)).outputs[0])


@resource("prop.cottage", "prop", "1.0.0", "Small crooked cottage with lit windows, for far hillsides.", ["village", "night", "warm"])
def cottage(location=(0, 0, 0), size=1.0, turn=0.0, seed=1, wall=(0.50, 0.42, 0.40)):
    random.seed(seed)
    root = g.empty("Cottage", location)
    root.scale, root.rotation_euler = (size,) * 3, (0, 0, turn)
    length, width, height = random.uniform(0.55, 0.8), 0.42, random.uniform(0.34, 0.5)
    plaster, slate = m.felt(wall, "cottage-wall", 20), m.enamel((0.20, 0.07, 0.07), "cottage-roof", 0.4)
    window = m.glow((1.0, 0.56, 0.20), 9, "cottage-window")
    g.superellipsoid("CottageWalls", (length / 2, width / 2, height / 2 + 0.06), plaster, root, (0, 0, height / 2 - 0.05), 9)
    peak, eave = height + random.uniform(0.26, 0.36), width / 2 + 0.07
    for side in (-1, 1):
        u = np.linspace(0, 1, 7)
        sag = 0.035 * np.sin(u * math.pi)
        top = [(x, side * eave * t, peak - (peak - height + 0.05) * t - dip) for t, dip in zip(u, sag) for x in np.linspace(-length / 2 - 0.06, length / 2 + 0.06, 8)]
        faces = [(r * 8 + k, r * 8 + k + 1, (r + 1) * 8 + k + 1, (r + 1) * 8 + k) for r in range(6) for k in range(7)]
        roof = g.mesh("CottageRoof", top, faces, slate, root, subdivide=1)
        thick = roof.modifiers.new("Thickness", "SOLIDIFY")
        thick.thickness, thick.offset = 0.04, 0
    for end in (-1, 1):
        x = end * (length / 2 - 0.012)
        g.mesh("CottageGable", [(x, -width / 2, height - 0.06), (x, width / 2, height - 0.06), (x, 0, peak - 0.02)], [(0, 1, 2)], plaster, root, smooth=False)
    chimney = g.superellipsoid("CottageChimney", (0.045, 0.045, 0.16), _stone_material(), root, (length * 0.25, 0.04, peak + 0.02), 6, 24, 12)
    for x in (-length * 0.22, length * 0.2):
        for y in (-1, 1):
            g.superellipsoid("CottageWindow", (0.05, 0.012, 0.065), window, root, (x, y * (width / 2 + 0.004), height * 0.48), 7, 24, 12)
    g.superellipsoid("CottageWindow", (0.012, 0.045, 0.06), window, root, (-length / 2 - 0.003, 0, height * 0.62), 7, 24, 12)
    return root


def pine(location, size, material, seed):
    """One layered conifer silhouette."""
    random.seed(seed)
    tiers, profile = 7, [(0.0, -0.1), (0.03, -0.1), (0.03, 0.12)]
    for k in range(tiers):
        reach, base = 0.26 * (1 - k / tiers) ** 0.85 + 0.02, 0.12 + 0.86 * k / tiers
        profile += [(reach, base), (reach * 0.42, base + 0.135)]
    obj = g.lathe("Pine", profile + [(0.0, 1.06)], material, sides=14, bevel=0.015)
    for v in obj.data.vertices:
        wobble = 1 + 0.22 * math.sin(5 * math.atan2(v.co.y, v.co.x) + v.co.z * 17 + seed)
        v.co.x *= wobble
        v.co.y *= wobble
    obj.location, obj.scale = location, (size, size, size * random.uniform(0.95, 1.3))
    return obj
