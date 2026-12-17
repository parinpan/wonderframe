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


def lathe(name, profile, material, parent=None, sides=96, bevel=0.01, squash=(1, 1), ring=False):
    """Spin a (radius, height) profile about Z, with softened edges and closed ends.
    With `ring`, the profile is a closed loop and the middle stays open."""
    rings = soften([*profile, profile[0], profile[1]], bevel)[1:-1] if ring else soften(profile, bevel)
    angles = np.arange(sides) * 2 * np.pi / sides
    vertices = [(r * np.cos(a) * squash[0], r * np.sin(a) * squash[1], z) for r, z in rings for a in angles]
    faces = []
    for level in range(len(rings) if ring else len(rings) - 1):
        above = (level + 1) % len(rings)
        for side in range(sides):
            nxt = (side + 1) % sides
            faces.append((level * sides + side, level * sides + nxt, above * sides + nxt, above * sides + side))
    if ring:
        obj = mesh(name, vertices, faces, material, parent)
        recalculate_normals(obj)
        return obj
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


def rounded_box(name, low, high, radius, material, parent=None, segments=6):
    """A box with generous rolled edges, given two opposite corners."""
    import bmesh

    low, high = np.array(low, float), np.array(high, float)
    work = bmesh.new()
    bmesh.ops.create_cube(work, size=1.0)
    for vertex in work.verts:
        vertex.co = (low + high) / 2 + np.array(vertex.co) * (high - low)
    if radius:
        bmesh.ops.bevel(work, geom=work.edges[:], offset=radius, segments=segments, profile=0.5, affect="EDGES")
    return _from_bmesh(name, work, material, parent)


def rod(name, start, end, radius, material=None, parent=None, sides=48):
    """A plain cylinder between two points, for cutting holes and for parts whose ends are hidden."""
    from mathutils import Vector

    start, end = Vector(start), Vector(end)
    turn = (end - start).to_track_quat("Z", "Y")
    ring = [turn @ Vector((radius * np.cos(a), radius * np.sin(a), 0)) for a in np.arange(sides) * 2 * np.pi / sides]
    vertices = [start + p for p in ring] + [end + p for p in ring]
    faces = [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)]
    faces += [tuple(reversed(range(sides))), tuple(range(sides, 2 * sides))]
    return mesh(name, vertices, faces, material, parent)


def plate(name, outline, thickness, material, parent=None):
    """An outline in the XZ plane cut from sheet, centred on y = 0."""
    import bmesh

    work = bmesh.new()
    face = work.faces.new([work.verts.new((x, -thickness / 2, z)) for x, z in outline])
    moved = bmesh.ops.extrude_face_region(work, geom=[face])
    bmesh.ops.translate(work, vec=(0, thickness, 0), verts=[v for v in moved["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    return _from_bmesh(name, work, material, parent)


def coil(name, radius, wire, turns, lengths, material, parent=None, steps=28, sides=10):
    """A spring along +X with two shape keys. "Squeezed" runs from lengths[0] (0) to lengths[1] (1),
    so the wire keeps its thickness as the spring shortens."""
    count = int(turns * steps) + 1

    def vertices(length):
        points = []
        for k in range(count):
            a, x = 2 * np.pi * k / steps, length * k / (count - 1)
            for side in range(sides):
                b = 2 * np.pi * side / sides
                reach = radius + wire * np.cos(b)
                points.append((x + wire * np.sin(b), reach * np.cos(a), reach * np.sin(a)))
        return points

    faces = [
        (k * sides + s, k * sides + (s + 1) % sides, (k + 1) * sides + (s + 1) % sides, (k + 1) * sides + s)
        for k in range(count - 1) for s in range(sides)
    ]
    obj = mesh(name, vertices(lengths[0]), faces, material, parent)
    recalculate_normals(obj)
    obj.shape_key_add(name="Basis")
    squeezed = obj.shape_key_add(name="Squeezed")
    for point, position in zip(squeezed.data, vertices(lengths[1])):
        point.co = position
    return obj


def carve(obj, cutters, keep=None):
    """Cut solids out of `obj` and bake the result. `keep` trims it to a box first. Cutters are used up."""
    steps = ([(keep, "INTERSECT")] if keep else []) + [(cutter, "DIFFERENCE") for cutter in cutters]
    for tool, operation in steps:
        modifier = obj.modifiers.new("Carve", "BOOLEAN")
        modifier.solver, modifier.operation, modifier.object = "EXACT", operation, tool
    bpy.context.view_layer.update()
    baked = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    obj.modifiers.clear()
    obj.data = baked
    for tool, _ in steps:
        bpy.data.objects.remove(tool)
    return obj


def copy_of(obj, name):
    twin = obj.copy()
    twin.data, twin.name = obj.data.copy(), name
    return link(twin)


def dress_edges(obj, width=0.006, angle=30):
    """Break hard edges so they catch light, and keep flat faces flat."""
    obj.data.set_sharp_from_angle(angle=math.radians(angle))
    modifier = obj.modifiers.new("Edges", "BEVEL")
    modifier.width, modifier.segments, modifier.limit_method, modifier.angle_limit = width, 2, "ANGLE", math.radians(angle)
    modifier.harden_normals = True
    return obj


def paint_section(obj, material, plane=0.0, facing=-1):
    """Give the flat face left by a cut at y = `plane` its own surface, as cutaway models do."""
    obj.data.materials.append(material)
    index = len(obj.data.materials) - 1
    for face in obj.data.polygons:
        if abs(face.center.y - plane) < 1e-4 and face.normal.y * facing > 0.99:
            face.material_index = index


def _from_bmesh(name, work, material, parent):
    data = bpy.data.meshes.new(name)
    work.to_mesh(data)
    work.free()
    data.shade_smooth()
    if material:
        data.materials.append(material)
    return link(bpy.data.objects.new(name, data), parent)
