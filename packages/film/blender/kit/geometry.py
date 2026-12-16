"""Shaping helpers. All smooth, all bevelled: nothing ships as a raw primitive."""

import math

import bpy
import numpy as np


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def mesh(name, vertices, faces, material=None, parent=None, subdivide=0, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(np.asarray(vertices, float).tolist(), [], [tuple(int(i) for i in f) for f in faces])
    data.validate()
    if smooth:
        data.shade_smooth()
    if material:
        data.materials.append(material)
    obj = link(bpy.data.objects.new(name, data), parent)
    if subdivide:
        modifier = obj.modifiers.new("Subdivide", "SUBSURF")
        modifier.levels = modifier.render_levels = subdivide
    return obj


def empty(name, location=(0, 0, 0), parent=None):
    obj = link(bpy.data.objects.new(name, None), parent)
    obj.location = location
    return obj


def soften(points, radius, steps=4):
    """Round the corners of an open 2D profile."""
    points = [np.array(p, float) for p in points]
    result = [points[0]]
    for before, corner, after in zip(points, points[1:], points[2:]):
        into, out = before - corner, after - corner
        reach = min(radius, np.linalg.norm(into) * 0.45, np.linalg.norm(out) * 0.45)
        a = corner + into / np.linalg.norm(into) * reach
        b = corner + out / np.linalg.norm(out) * reach
        for t in np.linspace(0, 1, steps + 1):
            result.append((1 - t) ** 2 * a + 2 * t * (1 - t) * corner + t * t * b)
    return result + [points[-1]]


def lathe(name, profile, material, parent=None, sides=96, bevel=0.01, squash=(1, 1)):
    """Spin a (radius, height) profile about Z, with softened edges and closed ends."""
    rings = soften(profile, bevel)
    angles = np.arange(sides) * 2 * np.pi / sides
    vertices = [(r * np.cos(a) * squash[0], r * np.sin(a) * squash[1], z) for r, z in rings for a in angles]
    faces = []
    for ring in range(len(rings) - 1):
        for side in range(sides):
            nxt = (side + 1) % sides
            faces.append((ring * sides + side, ring * sides + nxt, (ring + 1) * sides + nxt, (ring + 1) * sides + side))
    for ring, z in ((0, rings[0][1]), (len(rings) - 1, rings[-1][1])):
        centre = len(vertices)
        vertices.append((0, 0, z))
        for side in range(sides):
            a, b = ring * sides + side, ring * sides + (side + 1) % sides
            faces.append((centre, b, a) if ring == 0 else (centre, a, b))
    return mesh(name, vertices, faces, material, parent)


def tube(name, path, radius, material, parent=None, closed=False, flat=1.0, resolution=10):
    """A smooth tube through points. `radius` may be a list, one per point."""
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions, data.bevel_depth, data.bevel_resolution, data.resolution_u = "3D", 1.0, 6, resolution
    data.use_fill_caps = True
    spline = data.splines.new("NURBS")
    spline.points.add(len(path) - 1)
    radii = radius if hasattr(radius, "__len__") else [radius] * len(path)
    for point, position, r in zip(spline.points, path, radii):
        point.co, point.radius = (*position, 1.0), r
    spline.use_endpoint_u, spline.use_cyclic_u, spline.order_u = not closed, closed, min(4, len(path))
    data.materials.append(material)
    obj = link(bpy.data.objects.new(name, data), parent)
    obj.scale = (1, 1, flat)
    return obj


def superellipsoid(name, radii, material, parent=None, location=(0, 0, 0), power=2.6, columns=64, rows=32):
    """A pillow-soft volume, between a ball and a box."""
    lon = np.arange(columns) * 2 * np.pi / columns
    lat = -np.pi / 2 + np.pi * np.arange(1, rows) / rows
    unit = np.array([(math.cos(a) * math.cos(b), math.cos(a) * math.sin(b), math.sin(a)) for a in lat for b in lon] + [(0, 0, -1), (0, 0, 1)])
    unit /= (np.abs(unit) ** power).sum(axis=1, keepdims=True) ** (1 / power)
    faces = []
    for r in range(rows - 2):
        for k in range(columns):
            n = (k + 1) % columns
            faces.append((r * columns + k, r * columns + n, (r + 1) * columns + n, (r + 1) * columns + k))
    south, top = (rows - 1) * columns, (rows - 2) * columns
    for k in range(columns):
        n = (k + 1) % columns
        faces += [(south, n, k), (south + 1, top + k, top + n)]
    return mesh(name, unit * np.array(radii) + np.array(location), faces, material, parent)


def rounded_square(half, corner, per_corner=12):
    """Points and outward normals around a rounded square in the XZ plane."""
    points, normals = [], []
    for quarter in range(4):
        base = math.pi / 2 * quarter
        cx, cz = [(1, 1), (-1, 1), (-1, -1), (1, -1)][quarter]
        for step in range(per_corner + 1):
            a = base + math.pi / 2 * step / per_corner
            n = np.array([math.cos(a), 0, math.sin(a)])
            points.append(np.array([cx * (half - corner), 0, cz * (half - corner)]) + n * corner)
            normals.append(n)
    return np.array(points), np.array(normals)


def frame_ring(name, half, corner, section, material, parent=None, centre=(0, 0, 0)):
    """Sweep a closed (outward, depth) section around a rounded square."""
    points, normals = rounded_square(half, corner)
    closed = soften([*section, section[0], section[1]], 0.014)[1:-1]
    sides, loops = len(closed), len(points)
    vertices = [p + n * o + np.array([0, d, 0]) + np.array(centre) for p, n in zip(points, normals) for o, d in closed]
    faces = [
        (a * sides + s, a * sides + (s + 1) % sides, ((a + 1) % loops) * sides + (s + 1) % sides, ((a + 1) % loops) * sides + s)
        for a in range(loops) for s in range(sides)
    ]
    obj = mesh(name, vertices, faces, material, parent, subdivide=1)
    recalculate_normals(obj)
    return obj


def recalculate_normals(obj):
    import bmesh

    work = bmesh.new()
    work.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    work.to_mesh(obj.data)
    work.free()


def fuzz(obj, material, length, count, children=12, seed=1, group=None, clump=0.0, rough=0.02, thickness=1.0, steps=3):
    """Grow short fibres. This is what makes felt read as felt, and moss as moss."""
    obj.data.materials.append(material)
    obj.modifiers.new(f"Fuzz{seed}", "PARTICLE_SYSTEM")
    system = obj.particle_systems[-1]
    system.seed = seed
    s = system.settings
    s.type, s.count, s.hair_length, s.hair_step = "HAIR", count, length, steps
    s.use_advanced_hair = True
    s.material = len(obj.data.materials)
    s.child_type = "INTERPOLATED"
    s.child_percent, s.rendered_child_count = 1, children
    s.roughness_endpoint, s.roughness_2 = rough, rough
    s.clump_factor = clump
    s.brownian_factor = length * 0.25
    s.factor_random = length * 0.15
    s.root_radius, s.tip_radius, s.radius_scale = 1.0, 0.25, 0.01 * thickness
    s.render_step = s.display_step = steps
    if group:
        system.vertex_group_density = group
    return system
