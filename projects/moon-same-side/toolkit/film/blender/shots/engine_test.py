"""The same two bodies in Eevee and Cycles, timed. Used to choose the film renderer."""

import time

from assets import bodies
from kit import light, render


def main(arguments):
    out = arguments[0]
    for engine in arguments[1:] or ("eevee", "cycles"):
        scene = render.new_scene()
        earth, moon = bodies.earth(), bodies.moon()
        earth.location, earth.rotation_euler = (0, 0, -3.2), (0, 0, -2.0)
        moon.location, moon.rotation_euler = (1.6, -9.5, 5.2), (0, 0, -1.9)
        light.deep_space(scene, (0.75, 0.55, -0.35))
        render.camera(scene, render.bench(11), (0, -62, 3), (0, 0, 0.6), (0, -6, 0))
        (render.eevee(scene) if engine == "eevee" else render.cycles(scene))
        render.finish_grade(scene)
        for take in ("setup", "steady"):
            moon.location.x += 0.02
            started = time.time()
            render.still(scene, f"{out}/{engine}.png")
            print(f"WF {engine} {take} {time.time() - started:.1f}s")
