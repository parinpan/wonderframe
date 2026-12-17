"""Shapes. All smooth, all bevelled: nothing ships as a raw primitive."""

import math
from collections.abc import Sequence

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from .values import Technical, Tuning

type Point = Sequence[float]
type Material = bpy.types.Material | None
type Solid = bpy.types.Object

ORIGIN = (0.0, 0.0, 0.0)


def link(thing: Solid, parent: Solid | None = None) -> Solid:
    """Put an object in the scene."""
    bpy.context.scene.collection.objects.link(thing)
    thing.parent = parent
    return thing


def empty(name: str, location: Point = ORIGIN, parent: Solid | None = None) -> Solid:
    """Make an invisible handle, to move or turn several parts as one."""
    handle = link(bpy.data.objects.new(name, None), parent)
    handle.location = location
    return handle


def mesh(
    name: str,
    vertices: Sequence[Point],
    faces: Sequence[Sequence[int]],
    material: Material = None,
    parent: Solid | None = None,
    *,
    is_smooth: bool = True,
) -> Solid:
    """Make an object from points and faces, shaded as one smooth surface unless it is cut from flat ones."""
    data = bpy.data.meshes.new(name)
    data.from_pydata(np.asarray(vertices, float).tolist(), [], [tuple(int(index) for index in face) for face in faces])
    data.validate()
    return dress(name, data, material, parent, is_smooth=is_smooth)


def rounded_box(
    name: str,
    low: Point,
    high: Point,
    radius: float = 0.0,
    material: Material = None,
    parent: Solid | None = None,
    segments: int = Tuning.EDGE_SEGMENTS,
) -> Solid:
    """Make a box with rolled edges, given two opposite corners."""
    low, high = np.array(low, float), np.array(high, float)
    work = bmesh.new()
    bmesh.ops.create_cube(work, size=1.0)
    for vertex in work.verts:
        vertex.co = (low + high) / 2 + np.array(vertex.co) * (high - low)
    if radius:
        bmesh.ops.bevel(work, geom=work.edges[:], offset=radius, segments=segments, profile=0.5, affect="EDGES")
    return _from_bmesh(name, work, material, parent)


def plate(
    name: str, outline: Sequence[Point], thickness: float, material: Material, parent: Solid | None = None
) -> Solid:
    """Cut an outline in the XZ plane from sheet, centred on y = 0."""
    work = bmesh.new()
    face = work.faces.new([work.verts.new((x, -thickness / 2, z)) for x, z in outline])
    extruded = bmesh.ops.extrude_face_region(work, geom=[face])["geom"]
    lid = [part for part in extruded if isinstance(part, bmesh.types.BMVert)]
    bmesh.ops.translate(work, vec=(0, thickness, 0), verts=lid)
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    return _from_bmesh(name, work, material, parent)


def rod(
    name: str, start: Point, end: Point, radius: float, material: Material = None, sides: int = Tuning.ROD_SIDES
) -> Solid:
    """Make a plain cylinder between two points, for cutting holes and for parts whose ends are hidden."""
    start, end = Vector(start), Vector(end)
    turn = (end - start).to_track_quat("Z", "Y")
    circle = [turn @ Vector((radius * np.cos(angle), radius * np.sin(angle), 0)) for angle in _angles(sides)]
    vertices = [start + point for point in circle] + [end + point for point in circle]
    caps = [tuple(reversed(range(sides))), tuple(range(sides, 2 * sides))]
    return mesh(name, vertices, bands(2, sides) + caps, material)


def lathe(
    name: str,
    profile: Sequence[Point],
    material: Material,
    parent: Solid | None = None,
    sides: int = Tuning.LATHE_SIDES,
    *,
    bevel: float,
) -> Solid:
    """Spin an open (radius, height) profile about Z, with softened edges and closed ends."""
    rings = soften(profile, bevel)
    vertices = _spin(rings, sides)
    faces = bands(len(rings), sides)
    for level, is_bottom in ((0, True), (len(rings) - 1, False)):
        centre = len(vertices)
        vertices.append((0, 0, rings[level][1]))
        for side in range(sides):
            a, b = level * sides + side, level * sides + (side + 1) % sides
            faces.append((centre, b, a) if is_bottom else (centre, a, b))
    return mesh(name, vertices, faces, material, parent)


def lathe_ring(
    name: str,
    profile: Sequence[Point],
    material: Material,
    parent: Solid | None = None,
    sides: int = Tuning.LATHE_SIDES,
    *,
    bevel: float,
) -> Solid:
    """Spin a closed (radius, height) profile about Z, leaving the middle open."""
    rings = soften([*profile, profile[0], profile[1]], bevel)[1:-1]
    ring = mesh(name, _spin(rings, sides), bands(len(rings), sides, is_closed=True), material, parent)
    face_outwards(ring)
    return ring


def superellipsoid(
    name: str,
    radii: Point,
    material: Material = None,
    parent: Solid | None = None,
    location: Point = ORIGIN,
    *,
    power: float,
    columns: int = Tuning.PILLOW_COLUMNS,
    rows: int = Tuning.PILLOW_ROWS,
) -> Solid:
    """Make a pillow-soft volume, between a ball (power 2) and a box (power 14)."""
    latitudes = -np.pi / 2 + np.pi * np.arange(1, rows) / rows
    unit = [
        (math.cos(up) * math.cos(around), math.cos(up) * math.sin(around), math.sin(up))
        for up in latitudes
        for around in _angles(columns)
    ]
    unit = np.array([*unit, (0, 0, -1), (0, 0, 1)])
    unit /= (np.abs(unit) ** power).sum(axis=1, keepdims=True) ** (1 / power)
    faces = bands(rows - 1, columns)
    south, top = (rows - 1) * columns, (rows - 2) * columns
    for side in range(columns):
        following = (side + 1) % columns
        faces += [(south, following, side), (south + 1, top + side, top + following)]
    return mesh(name, unit * np.array(radii) + np.array(location), faces, material, parent)


def tube(
    name: str,
    path: Sequence[Point],
    radius: float | Sequence[float],
    material: Material,
    parent: Solid | None = None,
    *,
    is_closed: bool = False,
) -> Solid:
    """Sweep a round section smoothly along points, as thick throughout or with a radius for each of them."""
    radii = np.broadcast_to(radius, len(path)).tolist()
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.resolution_u = "3D", Tuning.TUBE_STEPS
    curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = 1.0, Tuning.TUBE_SIDES, True
    spline = curve.splines.new("NURBS")
    spline.points.add(len(path) - 1)
    for point, position, thickness in zip(spline.points, path, radii, strict=True):
        point.co, point.radius = (*position, 1.0), thickness
    spline.use_endpoint_u, spline.use_cyclic_u = not is_closed, is_closed
    spline.order_u = min(Technical.TUBE_ORDER, len(path))
    curve.materials.append(material)
    return link(bpy.data.objects.new(name, curve), parent)


def coil(
    name: str,
    radius: float,
    wire: float,
    turns: int,
    lengths: tuple[float, float],
    material: Material,
    parent: Solid | None = None,
) -> Solid:
    """Wind a spring along +X, with a shape key "Squeezed" that takes it from the first length to the second.

    The wire keeps its thickness as the spring shortens, which scaling would not.
    """
    steps, sides = Tuning.COIL_STEPS, Tuning.COIL_SIDES
    count = turns * steps + 1

    def wound(length: float) -> list[Point]:
        points = []
        for step in range(count):
            around, along = 2 * np.pi * step / steps, length * step / (count - 1)
            for angle in _angles(sides):
                reach = radius + wire * np.cos(angle)
                points.append((along + wire * np.sin(angle), reach * np.cos(around), reach * np.sin(around)))
        return points

    longest, shortest = lengths
    spring = mesh(name, wound(longest), bands(count, sides), material, parent)
    face_outwards(spring)
    spring.shape_key_add(name="Basis")
    squeezed = spring.shape_key_add(name="Squeezed")
    for point, position in zip(squeezed.data, wound(shortest), strict=True):
        point.co = position
    return spring


def bands(rings: int, sides: int, *, is_closed: bool = False) -> list[tuple[int, ...]]:
    """List the faces joining each ring of points to the next, and the last to the first when closed."""
    return [
        (
            level * sides + side,
            level * sides + (side + 1) % sides,
            (level + 1) % rings * sides + (side + 1) % sides,
            (level + 1) % rings * sides + side,
        )
        for level in range(rings if is_closed else rings - 1)
        for side in range(sides)
    ]


def grid(rows: int, columns: int) -> list[tuple[int, ...]]:
    """List the faces of a sheet, whose points were listed row by row."""
    return [
        (row * columns + k, row * columns + k + 1, (row + 1) * columns + k + 1, (row + 1) * columns + k)
        for row in range(rows - 1)
        for k in range(columns - 1)
    ]


def subdivide(solid: Solid, levels: int) -> Solid:
    """Round a coarse shape off by dividing its faces."""
    modifier = solid.modifiers.new("Subdivide", "SUBSURF")
    modifier.levels = modifier.render_levels = levels
    return solid


def thicken(solid: Solid, thickness: float, side: int) -> Solid:
    """Give a sheet a body: on the side it faces (1), the other (-1) or both (0)."""
    modifier = solid.modifiers.new("Thickness", "SOLIDIFY")
    modifier.thickness, modifier.offset = thickness, side
    return solid


def face_outwards(solid: Solid) -> None:
    """Turn every face of a closed shape the right way round, whatever order its points were listed in."""
    work = bmesh.new()
    work.from_mesh(solid.data)
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    work.to_mesh(solid.data)
    work.free()


def dress(
    name: str, data: bpy.types.Mesh, material: Material, parent: Solid | None, *, is_smooth: bool = True
) -> Solid:
    """Make an object of a mesh, in one material."""
    if is_smooth:
        data.shade_smooth()
    if material:
        data.materials.append(material)
    return link(bpy.data.objects.new(name, data), parent)


def _angles(sides: int) -> np.ndarray:
    return np.arange(sides) * 2 * np.pi / sides


def _spin(rings: Sequence[Point], sides: int) -> list[Point]:
    return [(radius * np.cos(angle), radius * np.sin(angle), z) for radius, z in rings for angle in _angles(sides)]


def soften(points: Sequence[Point], radius: float) -> list[np.ndarray]:
    """Round the corners of an open 2D profile."""
    points = [np.array(point, float) for point in points]
    softened = [points[0]]
    along = np.linspace(0, 1, Tuning.CORNER_STEPS + 1)
    for before, corner, after in zip(points, points[1:], points[2:], strict=False):
        into, out = before - corner, after - corner
        reach = min(radius, np.linalg.norm(into) * Technical.CORNER_SHARE, np.linalg.norm(out) * Technical.CORNER_SHARE)
        enter = corner + into / np.linalg.norm(into) * reach
        leave = corner + out / np.linalg.norm(out) * reach
        softened += [(1 - t) ** 2 * enter + 2 * t * (1 - t) * corner + t * t * leave for t in along]
    return [*softened, points[-1]]


def _from_bmesh(name: str, work: bmesh.types.BMesh, material: Material, parent: Solid | None) -> Solid:
    data = bpy.data.meshes.new(name)
    work.to_mesh(data)
    work.free()
    return dress(name, data, material, parent)
