"""Renders a shot's frames from the plan Remotion's side wrote.

Arguments: <plan.json> <shot id> <output folder> <draft|final> [first,last,step]
"""

import importlib
import json
import os
import time

import bpy

from kit import render

QUALITY = {"draft": (12, 40), "final": (48, 100)}  # samples, percent of full size


def main(arguments):
    plan_file, shot_id, out, quality, *span = arguments
    with open(plan_file) as source:
        shot = next(s for s in json.load(source)["shots"] if s["id"] == shot_id)
    samples, percent = QUALITY[quality]
    module, name = shot["blender"].split(".")
    scene = render.new_scene()
    render.cycles(scene, samples)
    scene.render.resolution_percentage = percent
    importlib.import_module(f"shots.{module}").SHOTS[name](scene, shot["durationInFrames"], shot["cues"])
    render.finish_grade(scene, 0.25)
    first, last, step = map(int, span[0].split(",")) if span else (0, shot["durationInFrames"] - 1, 1)
    for frame in range(first, last + 1, step):
        path = f"{out}/{frame:04d}.png"
        if os.path.exists(path):
            continue
        started = time.time()
        partial = f"{out}/partial-{frame:04d}.png"
        render.still(scene, partial, frame)
        os.replace(partial, path)
        print(f"WF {shot_id} {frame}/{last} {time.time() - started:.1f}s", flush=True)
