"""Measures what the camera will see, without rendering: where things are, how big, how hidden."""

import json
import os
import time

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

from . import finish
from .ledger import Ledger
from .stage import Stage

RAY_STEP = 4      # frames between occlusion samples
GRID = 24         # sight lines across an anchor, each way


def main(job, started):
    ledger = Ledger(job["root"], job["dependencies"])
    shot = job["shot"]
    scene = finish.new_scene(shot["size"], shot["fps"])
    stage = Stage(scene, shot, job["profile"])
    ledger.check()
    result = {"shot": shot["id"], "anchors": {target: [] for target in shot["watch"]}, "hidden": {target: [] for target in shot["watch"]}}
    for frame in range(stage.frames):
        scene.frame_set(frame)
        for target in shot["watch"]:
            result["anchors"][target].append(box(scene, stage, target))
            if frame % RAY_STEP == 0 or frame == stage.frames - 1:
                result["hidden"][target].append([frame, round(hidden(scene, stage, target), 3)])
    if job.get("calibrate"):
        result["calibration"] = calibrate(scene, stage, shot, job)
    result["seconds"] = round(time.time() - started, 2)
    with open(job["out"], "w") as out:
        json.dump(result, out)


def box(scene, stage, target):
    """Pixels from the top left: [left, top, right, bottom]."""
    size = stage.shot["size"]
    seen = [world_to_camera_view(scene, scene.camera, corner) for corner in stage.bounds(target)]
    if any(p.z <= 0 for p in seen):
        return None
    xs, ys = [p.x * size["width"] for p in seen], [(1 - p.y) * size["height"] for p in seen]
    return [round(v, 1) for v in (min(xs), min(ys), max(xs), max(ys))]


def hidden(scene, stage, target):
    """The share of an anchor that something else covers, judged on a grid of sight lines through the picture."""
    area = box(scene, stage, target)
    if area is None:
        return 1.0
    graph = bpy.context.evaluated_depsgraph_get()
    camera, size = scene.camera, stage.shot["size"]
    eye, turn = camera.matrix_world.translation, camera.matrix_world.to_quaternion()
    tall = camera.data.sensor_height / 2 / camera.data.lens
    parts = [part.evaluated_get(graph) for part in stage.parts(target)]
    inverses = [part.matrix_world.inverted() for part in parts]
    names = {part.name for part in parts}
    seen = covered = 0
    left, top, right, bottom = area
    for row in range(GRID):
        for column in range(GRID):
            x = left + (right - left) * (column + 0.5) / GRID
            y = top + (bottom - top) * (row + 0.5) / GRID
            if not (0 <= x < size["width"] and 0 <= y < size["height"]):
                continue
            ray = turn @ Vector(((x / size["height"] - size["width"] / size["height"] / 2) * 2 * tall, (0.5 - y / size["height"]) * 2 * tall, -1))
            struck, _, _, _, obj, _ = scene.ray_cast(graph, eye, ray.normalized())
            if struck and obj.name in names:
                seen += 1
            elif any(part.ray_cast(inverse @ eye, (inverse.to_3x3() @ ray).normalized())[0] for part, inverse in zip(parts, inverses)):
                covered += 1
    return covered / (seen + covered) if seen + covered else 1.0


def calibrate(scene, stage, shot, job):
    """Count real pixels: each anchor alone, then with everything in front of it."""
    finish.workbench(scene)
    shading = scene.display.shading
    shading.light, shading.color_type = "FLAT", "OBJECT"
    shading.show_cavity = shading.show_object_outline = shading.show_shadows = False
    scene.display.render_aa = "OFF"
    scene.render.resolution_percentage = 50
    world = scene.world
    solids = [o for o in scene.objects if o.type in ("MESH", "CURVE")]
    rows = []
    for frame in (0, stage.frames // 2, stage.frames - 1):
        for target in shot["watch"]:
            chosen = set(stage.parts(target))
            counts = []
            for others in (False, True):
                for obj in solids:
                    obj.color = (1, 1, 1, 1) if obj in chosen else (0, 0, 0, 1)
                    obj.hide_render = obj not in chosen and not others
                path = os.path.join(os.path.dirname(job["out"]), f"mask-{shot['id']}.png")
                finish.still(scene, path, frame)
                image = bpy.data.images.load(path, check_existing=False)
                pixels = image.pixels[:]
                counts.append(sum(1 for k in range(0, len(pixels), 4) if pixels[k] > 0.9 and pixels[k + 1] > 0.9))
                bpy.data.images.remove(image)
                os.remove(path)
            scene.frame_set(frame)
            for obj in solids:
                obj.hide_render = False
            if counts[0]:
                rows.append({"frame": frame, "anchor": target, "rays": round(hidden(scene, stage, target), 3), "pixels": round(1 - counts[1] / counts[0], 3)})
    scene.world = world
    return rows
