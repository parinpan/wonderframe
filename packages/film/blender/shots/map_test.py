"""Proves painted maps line up with measured geometry: renders bare longitude and
latitude targets and reads back the colour at known places."""

import bpy
import numpy as np
from mathutils import Vector

from assets import bodies
from kit import maps, render
from kit.shader import Shader

PLACES = {"Africa": (20, 5, 1), "Amazon": (-60, -5, 1), "Australia": (134, -25, 1), "Mid-Pacific": (-150, 5, 0), "Indian Ocean": (80, -25, 0)}


def main(arguments):
    scene = render.new_scene()
    render.cycles(scene, 1, False)
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform, scene.view_settings.look = "Standard", "None"
    scene.render.resolution_x = scene.render.resolution_y = 16
    s = Shader("probe")
    channels = s.node("ShaderNodeSeparateColor", Color=bodies.globe_texture(s, maps.earth_maps())).outputs
    probe = s.finish(s.node("ShaderNodeEmission", Color=channels[0]).outputs[0])
    vertices, quads, caps = bodies.globe(180, 90, lambda lons, lats: np.ones(len(lons)))
    bodies.fast_mesh("Probe", vertices, quads, caps, probe, None)
    camera = render.camera(scene, render.bench(22), (0, -5, 0), (0, 0, 0))
    camera.data.dof.use_dof, camera.data.lens = False, 2000
    failures = []
    for name, (lon, lat, expected) in PLACES.items():
        a, b = np.radians(lon), np.radians(lat)
        direction = Vector((np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)))
        render.aim(camera, direction * 5, (0, 0, 0))
        path = f"{arguments[0]}/probe-{name}.png"
        render.still(scene, path)
        seen = float(maps.read(path).mean())
        print(f"WF {name}: land expected {expected}, painted {seen:.2f}")
        if (seen > 0.5) != bool(expected):
            failures.append(name)
    if failures:
        raise AssertionError(f"maps do not match geometry at {failures}")
    print("WF maps agree with geometry")
