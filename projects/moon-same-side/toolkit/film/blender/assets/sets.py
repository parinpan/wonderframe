"""Places. A set is built once and shot from many angles."""

import math
import random

import bpy
import numpy as np
from mathutils import Vector, noise

from assets import bodies, props
from kit import geometry as g
from kit import light
from kit import materials as m
from kit import palette as c
from kit.resource import resource
from kit.shader import Shader


def night_sky(radius=400.0, stars=900, seed=7, floor=0.06):
    """Deep indigo above, moon-washed haze at the horizon, scattered stars."""
    s = Shader("night-sky")
    up = s.node("ShaderNodeSeparateXYZ", Vector=s.node("ShaderNodeVectorMath", {"operation": "NORMALIZE"}, _0=s.coords()).outputs[0]).outputs[2]
    colour = s.ramp(up, [(0.0, (0.20, 0.13, 0.22)), (0.05, (0.155, 0.135, 0.27)), (0.16, (0.05, 0.065, 0.19)), (0.36, (0.014, 0.022, 0.085)), (0.75, (0.005, 0.008, 0.032))])
    dome = g.superellipsoid("Sky", (radius,) * 3, s.finish(s.node("ShaderNodeEmission", Color=colour, Strength=0.85).outputs[0]), power=2, columns=96, rows=48)
    dome.visible_diffuse = dome.visible_shadow = False
    random.seed(seed)
    vertices, faces = [], []
    for _ in range(stars):
        z, a = random.uniform(floor, 0.95), random.uniform(0, 2 * math.pi)
        r = math.sqrt(1 - z * z)
        centre = Vector((r * math.cos(a), r * math.sin(a), z)) * radius * 0.97
        size = radius * 0.00055 * (0.5 + 2.2 * random.random() ** 5)
        side = centre.cross(Vector((0, 0, 1))).normalized()
        over = centre.cross(side).normalized()
        start = len(vertices)
        vertices += [centre + side * size * math.cos(k * math.pi / 4) + over * size * math.sin(k * math.pi / 4) for k in range(8)]
        faces.append(tuple(range(start, start + 8)))
    field = g.mesh("Stars", vertices, faces, m.glow((0.85, 0.88, 1.0), 5, "star"))
    field.visible_shadow = field.visible_diffuse = field.visible_glossy = False


def deep_sky(radius=5000.0, stars=2600, seed=11):
    """Space: near-black indigo with a faint dusty band, so the dark still has depth."""
    night_sky(radius, stars, seed, floor=-0.95)
    s = Shader("deep-sky")
    p = s.node("ShaderNodeVectorMath", {"operation": "NORMALIZE"}, _0=s.coords()).outputs[0]
    across = s.node("ShaderNodeVectorMath", {"operation": "DOT_PRODUCT"}, _0=p, _1=(0.80, 0.10, 0.59)).outputs["Value"]
    ragged = s.math("ADD", across, s.math("MULTIPLY", s.math("SUBTRACT", s.noise(p, 5, 9, 0.62), 0.5), 0.34))
    band = s.ramp(s.math("ABSOLUTE", ragged), [(0.0, 1.0), (0.10, 0.45), (0.26, 0.0)])
    dust = s.math("MULTIPLY", band, s.noise(p, 11, 9, 0.66))
    colour = s.mix(dust, (0.004, 0.006, 0.020), (0.060, 0.055, 0.135))
    bpy.data.objects["Sky"].data.materials[0] = s.finish(s.node("ShaderNodeEmission", Color=colour).outputs[0])


def moor_height(x, y):
    crest = -0.030 * x * x - 0.055 * max(0.0, y) ** 2 - 0.012 * min(0.0, y) ** 2
    rolling = 0.16 * noise.noise(Vector((x * 0.45, y * 0.45, 3.0))) + 0.035 * noise.noise(Vector((x * 1.9, y * 1.9, 9.0)))
    flat = min(1.0, (math.hypot(x, y) / 1.1) ** 2)
    return crest + rolling * flat


def ridge(name, distance, height, width, material, seed, roughness=0.35):
    columns, rows = 160, 10
    vertices = []
    for r in range(rows):
        t = r / (rows - 1)
        for k in range(columns):
            x = (k / (columns - 1) - 0.5) * width
            top = height * (0.62 + roughness * noise.noise(Vector((x / width * 7, seed, 0))) + 0.10 * noise.noise(Vector((x / width * 23, seed, 5))))
            vertices.append((x, distance - (1 - t) * height * 1.6, -0.6 * height + (top + 0.6 * height) * math.sin(t * math.pi / 2)))
    faces = [(r * columns + k, r * columns + k + 1, (r + 1) * columns + k + 1, (r + 1) * columns + k) for r in range(rows - 1) for k in range(columns - 1)]
    return g.mesh(name, vertices, faces, material), [vertices[(rows - 1) * columns + k] for k in range(columns)]


@resource("set.moor", "set", "1.0.0", "A mossy crest at night above layered felt hills and a lamplit village.", ["exterior", "night", "establishing"])
def moor(grass=1.0, village=True, seed=4):
    """Pip's mark is the origin; the view opens toward +Y."""
    night_sky()
    n, span = 150, 13.0
    axis = np.linspace(-span / 2, span / 2, n)
    vertices = [(x, y, moor_height(x, y)) for y in axis for x in axis]
    faces = [(r * n + k, r * n + k + 1, (r + 1) * n + k + 1, (r + 1) * n + k) for r in range(n - 1) for k in range(n - 1)]
    ground = g.mesh("Moor", vertices, faces, m.felt(tuple(v * 0.5 for v in c.MOSS_DEEP), "moor", 18, sheen=0.0))
    if grass > 0:
        cover = ground.vertex_groups.new(name="moss")
        for v in ground.data.vertices:
            distance = math.hypot(v.co.x, v.co.y)
            patch = 0.62 + 0.75 * noise.noise(Vector((v.co.x * 1.3, v.co.y * 1.3, 1.0)))
            cover.add([v.index], max(0.0, min(1.0, patch)) * min(1.0, max(0.15, distance / 0.6)) * (1.0 if distance < 4.5 else 0.5), "REPLACE")
        moss = m.fibre(tuple(v * 0.5 for v in c.MOSS_DEEP), tuple(v * 1.15 for v in c.MOSS), "moss")
        straw = m.fibre((0.16, 0.13, 0.05), (0.62, 0.48, 0.22), "straw")
        g.fuzz(ground, moss, 0.075, int(26000 * grass), 22, seed, "moss", clump=0.35, rough=0.03, thickness=0.42)
        g.fuzz(ground, straw, 0.21, int(2300 * grass), 5, seed + 1, "moss", clump=0.2, rough=0.05, thickness=0.36)
    random.seed(seed)
    for k, (x, y, size) in enumerate(((-0.62, 0.18, 0.16), (-0.80, -0.06, 0.08), (0.95, -0.5, 0.11), (-1.5, -1.0, 0.2), (1.9, 0.7, 0.24))):
        props.stone((x, y, moor_height(x, y) + size * 0.18), size, k + 3)
    tones = [(0.035, 0.06, 0.085), (0.055, 0.075, 0.14), (0.095, 0.105, 0.21), (0.145, 0.135, 0.27)]
    for k, (tone, distance, height, width) in enumerate(zip(tones, (17, 34, 62, 110), (1.1, 3.1, 7.2, 15.0), (44, 84, 150, 260))):
        hill, crest = ridge(f"Hill{k}", distance, height, width, m.felt(tone, f"hill-{k}", 6), seed + k * 3.7)
        hill.location.z = -2.3 - 0.4 * k
        if k < 2:
            needles = m.felt(tuple(v * 0.6 for v in tone), f"pine-{k}", 8)
            for tree in range(46 if k == 0 else 70):
                x, y, z = random.choice(crest)
                if village and k == 0 and -5.6 < x < -0.3:
                    continue
                props.pine((x, y - random.uniform(0.1, 0.5) * height, z - 2.45 - 0.4 * k), random.uniform(0.55, 1.05) * (1 + k * 0.7), needles, tree)
        if village and k == 0:
            for j, x in enumerate((-4.6, -3.7, -2.9, -1.9, -1.1)):
                _, y, z = min(crest, key=lambda p: abs(p[0] - x))
                props.cottage((x, y - 0.45 - 0.3 * (j % 2), z - 2.33 - 0.13 * (j % 2)), 0.95, random.uniform(-0.5, 0.5), j + 2)
    return ground


@resource("set.night-cloud", "set", "1.0.0", "A thin moonlit cloud bank that can be slid across the sky.", ["sky", "weather", "transition"])
def night_cloud(distance=70.0, height=12.0, width=60.0, depth=7.0, density=0.75, seed=2.0):
    s = Shader("night-cloud")
    p = s.coords()
    stretched = s.node("ShaderNodeMapping", Vector=p, Scale=(2.6, 1.6, 1.0), Location=(seed, seed, 0)).outputs[0]
    body = s.noise(stretched, 2.0, 9, 0.58, 0.5)
    axes = s.node("ShaderNodeSeparateXYZ", Vector=p).outputs
    edge = s.math("SUBTRACT", 1.0, s.math("ADD", s.math("POWER", s.math("ABSOLUTE", axes[1]), 2.0), s.math("POWER", s.math("ABSOLUTE", axes[0]), 4.0)), True)
    cover = s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHSTEP"}, Value=s.math("MULTIPLY", body, s.math("POWER", edge, 0.6)), From_Min=0.30, From_Max=0.66).outputs[0]
    glow = s.node("ShaderNodeEmission", Color=s.mix(body, (0.10, 0.12, 0.26), (0.42, 0.44, 0.66)), Strength=0.8).outputs[0]
    material = s.finish(s.node("ShaderNodeMixShader", Fac=s.math("MULTIPLY", cover, density), _1=s.node("ShaderNodeBsdfTransparent").outputs[0], _2=glow).outputs[0])
    sheet = g.mesh("NightCloud", [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [(0, 1, 2, 3)], material)
    sheet.location, sheet.scale, sheet.rotation_euler = (0, distance, height), (width / 2, depth / 2, 1), (math.pi / 2, 0, 0)
    sheet.visible_shadow = sheet.visible_diffuse = sheet.visible_glossy = False
    return sheet


@resource("set.moon-in-sky", "set", "1.0.0", "The Moon hung in a sky, near side toward the viewer, with its own sunlight.", ["moon", "night"])
def moon_in_sky(direction, distance=90.0, degrees=13.0, tilt=-18.0, strength=5.5, detail=1440, limb=0.0, halo=0.14):
    """`degrees` is its drawn width. The real one spans 0.5; record the cheat in the episode.
    `limb` moves the light off-axis so craters catch it."""
    direction = Vector(direction).normalized()
    root = bodies.moon(detail=detail)
    root.location = direction * distance
    size = math.tan(math.radians(degrees / 2)) * distance / bodies.MOON_RADIUS
    root.scale = (size,) * 3
    from mathutils import Matrix

    facing = -direction
    east = Vector((0, 0, 1)).cross(facing).normalized()
    north = facing.cross(east)
    frame = Matrix((facing, east, north)).transposed()
    root.rotation_euler = (Matrix.Rotation(math.radians(tilt), 3, facing) @ frame).to_euler()
    towards = direction * 1.0 + east * math.sin(math.radians(limb)) - north * 0.10
    lamp = light.sun("MoonSun", towards, strength, (1.0, 0.95, 0.86), 0.01)
    receivers = bpy.data.collections.new("OnlyMoon")
    for child in root.children:
        receivers.objects.link(child)
    lamp.light_linking.receiver_collection = receivers
    lamp.light_linking.blocker_collection = receivers
    if halo > 0:
        _halo(direction * (distance + 12), math.tan(math.radians(degrees / 2)) * (distance + 12), halo)
    return root


def _halo(centre, radius, strength):
    """Moonlight caught in damp air: brightest at the rim, gone within three radii."""
    s = Shader("halo")
    reach = s.node("ShaderNodeVectorMath", {"operation": "LENGTH"}, _0=s.coords()).outputs["Value"]
    fall = s.ramp(reach, [(0.0, 1.0), (0.30, 1.0), (0.42, 0.42), (0.65, 0.10), (1.0, 0.0)])
    light_out = s.node("ShaderNodeEmission", Color=(0.62, 0.66, 1.0), Strength=s.math("MULTIPLY", fall, strength)).outputs[0]
    material = s.finish(s.node("ShaderNodeAddShader", _0=light_out, _1=s.node("ShaderNodeBsdfTransparent").outputs[0]).outputs[0])
    disc = g.mesh("Halo", [(math.cos(a), math.sin(a), 0) for a in np.arange(64) * math.pi / 32], [tuple(range(64))], material)
    disc.location, disc.scale = centre, (radius * 3.3,) * 3
    disc.rotation_euler = centre.to_track_quat("Z", "Y").to_euler()
    disc.visible_shadow = disc.visible_diffuse = disc.visible_glossy = False


@resource("set.workshop", "set", "1.0.0", "Pip's night workshop: walnut bench, crowded shelf, lamps falling out of focus.", ["interior", "warm", "explain"])
def workshop(seed=3, shelf_height=0.18):
    """The bench top is z = 0 and centred on the origin; the far wall is at y = 3.4."""
    random.seed(seed)
    for k in range(9):
        board = g.superellipsoid("BenchBoard", (2.6, 0.268, 0.06), m.walnut(f"bench-{k}", 1.1, "X"), power=14, columns=96, rows=16)
        board.location = (0.02 * (k % 2), 0.775 - 0.545 * k, -0.06 - 0.002 * (k % 3))
    wall = m.felt(tuple(v * 0.35 for v in c.TEAL), "workshop-wall", 10)
    g.mesh("Wall", [(-6, 3.4, -5), (6, 3.4, -5), (6, 3.4, 5), (-6, 3.4, 5)], [(0, 1, 2, 3)], wall)
    shelf = g.superellipsoid("Shelf", (2.8, 0.26, 0.045), m.walnut("shelf", 1.1, "X"), location=(0, 3.1, shelf_height), power=12)
    tones = (c.TEAL, c.MUSTARD, c.PLASTER_DARK, c.INDIGO, c.MOSS)
    x = -2.2
    while x < 2.2:
        height, width = random.uniform(0.2, 0.52), random.uniform(0.07, 0.13)
        kind = random.choice(("jar", "jar", "book", "brass"))
        material = m.brass("shelf-brass") if kind == "brass" else m.enamel(random.choice(tones), "shelf-ware", 0.4)
        if kind == "book":
            g.superellipsoid("ShelfBook", (width * 0.35, 0.14, height * 0.55), material, location=(x, 3.08, shelf_height + 0.045 + height * 0.55), power=9, columns=32, rows=16)
        else:
            profile = [(0, 0), (width * 0.7, 0), (width, height * 0.35), (width * 0.85, height * 0.7), (width * 0.45, height * 0.85), (width * 0.55, height), (0, height)]
            g.lathe("ShelfJar", profile, material, sides=40, bevel=0.02).location = (x, 3.08, shelf_height + 0.045)
        x += width * 2 + random.uniform(0.03, 0.10)
    for x, z in ((-1.15, shelf_height + 0.18), (0.95, shelf_height + 0.18), (1.75, shelf_height + 0.77), (-1.9, shelf_height + 0.97)):
        g.superellipsoid("ShelfLamp", (0.028, 0.028, 0.036), m.glow((1.0, 0.42, 0.12), 30, "shelf-lamp"), location=(x, 2.75, z), power=2, columns=20, rows=10)
        light.point("ShelfLampLight", (x, 2.65, z), 4, c.LAMP, 0.06)
