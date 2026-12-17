"""Shared helpers for Wonderframe asset builds. Runs inside Blender.

Authoring convention (Blender is Z-up, glTF is Y-up):
  Blender +X -> glTF +X,  Blender +Z -> glTF +Y,  Blender -Y -> glTF +Z.
For planets this puts 0 degrees longitude on +X and north on +Y.
"""

import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

PACKAGE = Path(__file__).resolve().parent.parent
SOURCES = PACKAGE / "sources"


def start(asset_id):
    """Empty the scene and return the asset's manifest."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return json.loads((PACKAGE / "library" / asset_id / "manifest.json").read_text())


def km_to_units(manifest, km):
    return km * 1000.0 / manifest["metresPerUnit"]


def material(slot):
    """Materials are named slots only; @wonderframe/style gives them a look."""
    existing = bpy.data.materials.get(slot)
    return existing or bpy.data.materials.new(slot)


def lonlat_to_unit(lon_deg, lat_deg):
    lon, lat = np.radians(lon_deg), np.radians(lat_deg)
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], axis=-1)


def mesh_object(name, vertices, faces, slot, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in vertices], [], [tuple(f) for f in faces])
    mesh.validate()
    mesh.materials.append(material(slot))
    mesh.shade_smooth() if smooth else mesh.shade_flat()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def empty(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = location
    obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    return obj


def globe_grid(columns, rows):
    """Longitudes, latitudes and faces of a closed globe with single pole vertices."""
    lon = -180.0 + 360.0 * np.arange(columns) / columns
    lat = -90.0 + 180.0 * np.arange(1, rows) / rows
    lons = np.concatenate([np.tile(lon, rows - 1), [0.0, 0.0]])
    lats = np.concatenate([np.repeat(lat, columns), [-90.0, 90.0]])
    south, north = (rows - 1) * columns, (rows - 1) * columns + 1
    faces = []
    for row in range(rows - 2):
        for col in range(columns):
            nxt = (col + 1) % columns
            faces.append((row * columns + col, row * columns + nxt, (row + 1) * columns + nxt, (row + 1) * columns + col))
    top = (rows - 2) * columns
    for col in range(columns):
        nxt = (col + 1) % columns
        faces.append((south, nxt, col))
        faces.append((north, top + col, top + nxt))
    return lons, lats, faces


def export(manifest, animated=False):
    path = PACKAGE / "library" / manifest["id"] / f"{manifest['id']}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_yup=True,
        export_apply=not animated,
        export_animations=animated,
        export_animation_mode="NLA_TRACKS",
        export_optimize_animation_size=True,
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_extras=False,
    )
    print(f"WONDERFRAME exported {path}")


def fail_loudly(build):
    """Blender exits 0 on script errors unless told otherwise."""
    try:
        build()
    except Exception:
        import traceback

        traceback.print_exc()
        sys.stdout.flush()
        sys.exit(1)
