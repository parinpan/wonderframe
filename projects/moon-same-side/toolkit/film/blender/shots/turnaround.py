"""Character sheet: Pip from the front, three-quarter and back, plus a face close-up."""

import math

from assets import pip as puppet
from assets.pip import Move
from kit import geometry as g
from kit import light, materials, palette, render


def main(arguments):
    out, samples = arguments[0], int(arguments[1]) if len(arguments) > 1 else 48
    scene = render.new_scene()
    render.cycles(scene, samples, False)
    scene.render.resolution_x = scene.render.resolution_y = 900
    rig = puppet.pip()
    puppet.apply(rig, {"head": Move(tilt=3), "lid_L": Move(nod=0.12), "lid_R": Move(nod=0.12)})
    g.lathe("Floor", [(0, -0.03), (6, -0.03), (6, 0), (0, 0)], materials.felt(palette.INDIGO, "floor", 30))
    light.workbench(scene, (0, 0, 0.55), 0.8, key=260, rim=240)
    render.finish_grade(scene, 0.15)
    for name, degrees in (("front", 0), ("three-quarter", 38), ("back", 150)):
        a = math.radians(degrees)
        camera = render.camera(scene, render.bench(11), (4.2 * math.sin(a), -4.2 * math.cos(a), 0.85), (0, 0, 0.54))
        camera.data.sensor_height = 24
        render.still(scene, f"{out}/{name}.png")
    camera = render.camera(scene, render.portrait(5.6), (0.55, -2.0, 0.78), (0, -0.1, 0.69), (0.05, -0.2, 0.69))
    camera.data.sensor_height = 24
    render.still(scene, f"{out}/face.png")
