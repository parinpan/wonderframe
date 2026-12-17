"""Planets and moons: measured shapes in Wonderframe's handmade finish.

One unit is 1,000 km. 0 degrees longitude is +X, 90 E is +Y, north is +Z.
"""

import bpy
import numpy as np

from kit import maps
from kit import palette as c
from kit.geometry import empty, mesh
from kit.resource import resource
from kit.shader import Shader

MOON_RADIUS = 1.7374
EARTH_EQUATORIAL, EARTH_POLAR = 6.3781, 6.3568


def globe(columns, rows, radius_at):
    """A closed globe. `radius_at(lons, lats)` gives each vertex its measured height."""
    lon = -180 + 360 * np.arange(columns) / columns
    lat = -90 + 180 * np.arange(1, rows) / rows
    lons = np.concatenate([np.tile(lon, rows - 1), [0, 0]])
    lats = np.concatenate([np.repeat(lat, columns), [-90, 90]])
    a, b = np.radians(lons), np.radians(lats)
    unit = np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], axis=1)
    k = np.arange(columns)
    n = (k + 1) % columns
    rings = np.arange(rows - 2)[:, None] * columns
    quads = np.stack([rings + k, rings + n, rings + columns + n, rings + columns + k], axis=-1).reshape(-1, 4)
    south, top = (rows - 1) * columns, (rows - 2) * columns
    caps = [(south, int(j), int(i)) for i, j in zip(k, n)] + [(south + 1, top + int(i), top + int(j)) for i, j in zip(k, n)]
    return unit * radius_at(lons, lats)[:, None], quads, caps


def fast_mesh(name, vertices, quads, caps, material, parent):
    data = bpy.data.meshes.new(name)
    corners = np.concatenate([quads.ravel(), np.array(caps).ravel()])
    starts = np.concatenate([np.arange(len(quads)) * 4, len(quads) * 4 + np.arange(len(caps)) * 3])
    data.vertices.add(len(vertices))
    data.vertices.foreach_set("co", vertices.astype(np.float32).ravel())
    data.loops.add(len(corners))
    data.loops.foreach_set("vertex_index", corners.astype(np.int32))
    data.polygons.add(len(starts))
    data.polygons.foreach_set("loop_start", starts.astype(np.int32))
    data.update(calc_edges=True)
    data.shade_smooth()
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def globe_texture(s, path):
    """Sample an equirectangular map by direction. Seamless, and needs no UVs."""
    # Blender centres the map on +X but runs longitude westward, so Y is mirrored.
    # shots/map_test.py proves that paint and relief agree.
    direction = s.node("ShaderNodeMapping", {"vector_type": "POINT"}, Vector=s.coords(), Scale=(1, -1, 1)).outputs[0]
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = "Non-Color"
    return s.node("ShaderNodeTexEnvironment", {"image": image, "interpolation": "Cubic"}, Vector=direction).outputs[0]


def plaster_moon(tint=1.0):
    s = Shader("plaster-moon")
    p = s.coords()
    albedo = s.node("ShaderNodeSeparateColor", Color=globe_texture(s, maps.SOURCES / "lroc_color_poles_4k.tif")).outputs[0]
    stops = [(0.24, tuple(v * 0.5 for v in c.PLASTER_DARK)), (0.45, tuple(v * 0.85 for v in c.PLASTER_DARK)), (0.64, tuple(v * 0.82 for v in c.PLASTER)), (0.84, c.PLASTER)]
    tone = s.ramp(albedo, stops)
    # Casting wash: pigment settles in hollows, as it does on a hand-finished globe.
    hollow = s.node("ShaderNodeAmbientOcclusion", {"samples": 8}, Distance=0.05).outputs["AO"]
    tone = s.mix(hollow, tuple(v * 0.35 for v in c.PLASTER_DARK), tone)
    relief = s.node("ShaderNodeSeparateColor", Color=globe_texture(s, maps.SOURCES / "ldem_16_uint.tif")).outputs[0]
    craters = s.bump(relief, 0.6, 1.1)
    grain = s.bump(s.noise(p, 70, 8, 0.7), 0.10, 0.006, craters)
    surface = s.node("ShaderNodeBsdfPrincipled", Base_Color=tone, Roughness=0.88, Normal=grain, Diffuse_Roughness=0.6, Sheen_Weight=0.08).outputs[0]
    return s.finish(surface)


@resource("body.moon", "body", "2.0.0", "The Moon from LRO laser altimetry and colour, finished as cast plaster.", ["moon", "space", "measured"])
def moon(name="Moon", relief=4.5, detail=1440, parent=None):
    """`relief` exaggerates height; 1.0 is true to life and almost smooth."""
    metres = maps.sample(maps.read(maps.SOURCES / "ldem_16_uint.tif"), *_grid(detail)) * 65535 * 0.5 - 10_000
    vertices, quads, caps = globe(detail, detail // 2, lambda lons, lats: MOON_RADIUS + relief * metres / 1e6)
    root = empty(name, parent=parent)
    fast_mesh(f"{name}Surface", vertices, quads, caps, plaster_moon(), root)
    return root


def _grid(detail):
    rows = detail // 2
    lon = -180 + 360 * np.arange(detail) / detail
    lat = -90 + 180 * np.arange(1, rows) / rows
    return np.concatenate([np.tile(lon, rows - 1), [0, 0]]), np.concatenate([np.repeat(lat, detail), [-90, 90]])


# Centre longitude, latitude, half-width, half-height in degrees, strength. Broad
# positions of the major drylands; their edges are drawn, not surveyed.
DRYLANDS = (
    (8, 23, 27, 9, 1.0), (28, 24, 12, 9, 1.0), (46, 23, 13, 9, 1.0), (60, 31, 12, 7, 0.8), (72, 27, 5, 4, 0.7),
    (62, 42, 13, 6, 0.8), (84, 39, 11, 5, 0.9), (104, 42, 12, 5, 0.8), (21, -24, 8, 7, 0.75), (45, 6, 7, 6, 0.6),
    (131, -25, 17, 8, 0.9), (-112, 34, 8, 8, 0.7), (-69, -24, 3, 9, 0.9), (-68, -43, 4, 8, 0.6),
)


def dryness():
    def field(lons, lats):
        total = np.zeros(len(lons))
        for lon, lat, width, height, strength in DRYLANDS:
            distance = np.hypot((lons - lon) / width, (lats - lat) / height)
            total = np.maximum(total, strength * (1 - maps.smoothstep(0.55, 1.25, distance)))
        return total
    return field


def enamel_earth(path):
    s = Shader("enamel-earth")
    p = s.coords()
    channels = s.node("ShaderNodeSeparateColor", Color=globe_texture(s, path)).outputs
    height, shoal, ice = channels[0], channels[1], channels[2]
    land = s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHSTEP"}, Value=height, From_Min=0.2, From_Max=0.4).outputs[0]
    swirl = s.noise(p, 1.1, 5, 0.6, 1.2)
    deep = s.mix(swirl, tuple(v * 0.35 for v in c.SEA), c.SEA)
    water = s.mix(s.math("POWER", shoal, 1.6), deep, c.SHOAL)
    sea = s.node("ShaderNodeBsdfPrincipled", Base_Color=water, Roughness=0.5, Specular_IOR_Level=0.35, Coat_Weight=0.35, Coat_Roughness=0.22, Normal=s.bump(s.noise(p, 9, 3), 0.08, 0.03)).outputs[0]
    weave = s.noise(p, 26, 8, 0.72, 0.8)
    meadow = s.mix(s.noise(p, 1.7, 6, 0.65), c.MOSS_DEEP, c.MOSS)
    meadow = s.mix(s.math("MULTIPLY", weave, 0.7), meadow, tuple(v * 1.45 for v in c.MOSS))
    dry = s.node("ShaderNodeAttribute", {"attribute_name": "dryness"}).outputs["Fac"]
    torn = s.math("ADD", dry, s.math("MULTIPLY", s.math("SUBTRACT", s.noise(p, 2.4, 8, 0.7), 0.5), 0.7))
    arid = s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHSTEP"}, Value=torn, From_Min=0.25, From_Max=0.75).outputs[0]
    sand = s.mix(s.noise(p, 5, 6, 0.6), (0.50, 0.30, 0.13), (0.78, 0.55, 0.30))
    ground = s.mix(ice, s.mix(arid, meadow, sand), c.ICE)
    felted = s.bump(weave, 0.8, 0.05)
    field = s.node("ShaderNodeBsdfPrincipled", Base_Color=ground, Roughness=0.95, Normal=felted, Sheen_Weight=0.5, Sheen_Tint=(0.8, 0.9, 0.6)).outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=land, _1=sea, _2=field).outputs[0])


def cloud_layer(cover, drift):
    """Decorative weather, torn along the winds. It casts real shadows."""
    s = Shader("cloud")
    p = s.node("ShaderNodeMapping", Vector=s.coords(), Location=(drift, 0, 0), Scale=(0.3, 0.3, 0.48)).outputs[0]
    density = s.noise(p, 1.5, 12, 0.6, 0.55)
    mask = s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHSTEP"}, Value=density, From_Min=1 - cover, From_Max=1 - cover + 0.16).outputs[0]
    body = s.node("ShaderNodeBsdfPrincipled", Base_Color=(0.94, 0.95, 0.97), Roughness=1.0, Subsurface_Weight=0.4, Subsurface_Radius=(0.3, 0.3, 0.35), Normal=s.bump(density, 1.0, 0.7)).outputs[0]
    clear = s.node("ShaderNodeBsdfTransparent").outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=s.math("MULTIPLY", mask, 0.94), _1=clear, _2=body).outputs[0])


def air_glow(strength):
    """A thin lit limb, strongest at grazing angles and only on the sunlit side."""
    s = Shader("air")
    facing = s.node("ShaderNodeLayerWeight", Blend=0.5).outputs["Facing"]
    limb = s.ramp(facing, [(0.0, 0.0), (0.55, 0.04), (0.86, 0.75), (0.97, 0.12), (1.0, 0.0)])
    scatter = s.node("ShaderNodeBsdfTranslucent", Color=(0.35, 0.62, 1.0)).outputs[0]
    bounce = s.node("ShaderNodeBsdfDiffuse", Color=(0.35, 0.62, 1.0)).outputs[0]
    lit = s.node("ShaderNodeAddShader", _0=scatter, _1=bounce).outputs[0]
    clear = s.node("ShaderNodeBsdfTransparent").outputs[0]
    return s.finish(s.node("ShaderNodeMixShader", Fac=s.math("MULTIPLY", limb, strength, True), _1=clear, _2=lit).outputs[0])


@resource("body.earth", "body", "2.0.0", "Earth at true proportions: glazed enamel seas, felted land, ice, cloud and air.", ["earth", "space", "measured"])
def earth(name="Earth", cover=0.47, air=0.7, detail=1440, land_height=0.075, drift=0.0, parent=None):
    """`cover` sets cloudiness. Coasts and ice are measured; clouds and felt texture are decorative."""
    path = maps.earth_maps()
    heights = maps.sample(maps.read(path), *_grid(detail))

    def radius(lons, lats):
        b = np.radians(lats)
        sea_level = EARTH_EQUATORIAL * EARTH_POLAR / np.hypot(EARTH_POLAR * np.cos(b), EARTH_EQUATORIAL * np.sin(b))
        return sea_level + land_height * heights

    root = empty(name, parent=parent)
    surface = fast_mesh(f"{name}Surface", *globe(detail, detail // 2, radius), enamel_earth(path), root)
    dry = surface.data.attributes.new("dryness", "FLOAT", "POINT")
    dry.data.foreach_set("value", dryness()(*_grid(detail)).astype(np.float32))
    if cover > 0:
        shell = globe(360, 180, lambda lons, lats: np.full(len(lons), EARTH_EQUATORIAL + 0.11))
        fast_mesh(f"{name}Clouds", *shell, cloud_layer(cover, drift), root)
    if air > 0:
        shell = globe(360, 180, lambda lons, lats: np.full(len(lons), EARTH_EQUATORIAL * 1.035))
        fast_mesh(f"{name}Air", *shell, air_glow(air), root)
    return root
