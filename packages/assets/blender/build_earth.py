"""Earth: true ellipsoid, with continents triangulated from Natural Earth coastlines."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import numpy as np
import wonderframe as wf
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

LAND_HEIGHT_KM = 70.0
SKIRT_DEPTH_KM = 60.0
MAX_EDGE_DEGREES = 2.0
INTERIOR_SPACING_DEGREES = 3.0
GREENLAND_POINT = (-40.0, 72.0)
MAP_EDGE = 179.999


def densify(ring):
    """Split long edges so they follow the globe's curve."""
    points = []
    for (x0, y0), (x1, y1) in zip(ring[:-1], ring[1:]):
        steps = max(1, int(np.ceil(max(abs(x1 - x0), abs(y1 - y0)) / MAX_EDGE_DEGREES)))
        points += [(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps) for i in range(steps)]
    return points


def inside(points, rings):
    """Even-odd test against every ring, so holes such as the Caspian stay open."""
    result = np.zeros(len(points), bool)
    px, py = points[:, 0], points[:, 1]
    for ring in rings:
        r = np.asarray(ring)
        for (x0, y0), (x1, y1) in zip(r, np.roll(r, -1, axis=0)):
            if y0 == y1:
                continue
            crosses = (y0 > py) != (y1 > py)
            result ^= crosses & (px < (x1 - x0) * (py - y0) / (y1 - y0) + x0)
    return result


def interior_points(rings):
    outer = np.asarray(rings[0])
    (west, south), (east, north) = outer.min(axis=0), outer.max(axis=0)
    grid = []
    for lat in np.arange(south + 1.5, north, INTERIOR_SPACING_DEGREES):
        spacing = INTERIOR_SPACING_DEGREES / max(np.cos(np.radians(lat)), 0.08)
        grid += [(lon, lat) for lon in np.arange(west + spacing / 2, east, spacing)]
    if not grid:
        return []
    candidates = np.asarray(grid)
    return [tuple(p) for p in candidates[inside(candidates, rings)]]


def on_map_seam(a, b):
    return (abs(a[0]) > MAP_EDGE and abs(b[0]) > MAP_EDGE) or (a[1] < -89.99 and b[1] < -89.99)


def build():
    manifest = wf.start("earth")
    equatorial = wf.km_to_units(manifest, manifest["radiiKm"]["equatorial"])
    polar = wf.km_to_units(manifest, manifest["radiiKm"]["polar"])
    top, bottom = (wf.km_to_units(manifest, km) for km in (LAND_HEIGHT_KM, LAND_HEIGHT_KM - SKIRT_DEPTH_KM - 30.0))

    def surface(lonlat, height):
        unit = wf.lonlat_to_unit(lonlat[:, 0], lonlat[:, 1])
        return unit * np.array([equatorial, equatorial, polar]) + unit * height

    root = wf.empty("Earth")
    lons, lats, faces = wf.globe_grid(180, 90)
    wf.mesh_object("Ocean", surface(np.stack([lons, lats], axis=-1), 0.0), faces, "ocean").parent = root

    parts = {"Land": ([], []), "Ice": ([], [])}
    features = json.loads((wf.SOURCES / "ne_110m_land.geojson").read_text())["features"]
    for feature in features:
        geometry = feature["geometry"]
        polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        for polygon in polygons:
            rings = [densify(ring) for ring in polygon]
            points, edges = [], []
            for ring in rings:
                first = len(points)
                points += ring
                edges += [(first + i, first + (i + 1) % len(ring)) for i in range(len(ring))]
            points += interior_points(rings)
            out, _, triangles, *_ = delaunay_2d_cdt([Vector(p) for p in points], edges, [], 0, 1e-6)
            flat = np.array([tuple(p) for p in out])
            triangles = np.array(triangles)
            triangles = triangles[inside(flat[triangles].mean(axis=1), rings)]
            a, b, c = (flat[triangles[:, i]] for i in range(3))
            signed = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
            triangles[signed < 0] = triangles[signed < 0][:, ::-1]

            is_ice = flat[:, 1].max() < -60 or inside(np.array([GREENLAND_POINT]), rings)[0]
            vertices, part_faces = parts["Ice" if is_ice else "Land"]
            base = len(vertices)
            vertices.extend(surface(flat, top))
            part_faces.extend((triangles + base).tolist())

            directed = {(int(t[i]), int(t[(i + 1) % 3])) for t in triangles for i in range(3)}
            rim = [(i, j) for i, j in directed if (j, i) not in directed and not on_map_seam(flat[i], flat[j])]
            lowered = surface(flat, bottom)
            raised = surface(flat, top)
            for i, j in sorted(rim):
                start = len(vertices)
                vertices.extend([raised[i], raised[j], lowered[j], lowered[i]])
                part_faces.append((start + 1, start, start + 3, start + 2))

    for name, (vertices, part_faces) in parts.items():
        wf.mesh_object(name, vertices, part_faces, name.lower()).parent = root

    wf.empty("NorthPole", (0, 0, polar), root)
    wf.export(manifest)


wf.fail_loudly(build)
