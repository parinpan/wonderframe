"""Renders frames of one shot: plates, style stills, storyboard panels, or a .blend to open."""

import os
import time

import bpy

from . import finish
from .ledger import Ledger
from .stage import Stage


def main(job, started):
    ledger = Ledger(job["root"], job["dependencies"])
    shot, quality = job["shot"], job["quality"]
    scene = finish.new_scene(shot["size"], shot["fps"], quality["percent"])
    stage = Stage(scene, shot, job["profile"])
    if quality["engine"] == "workbench":
        finish.workbench(scene)
    else:
        finish.cycles(scene, quality["samples"])
        finish.bloom(scene, stage.look.bloom)
    ledger.check()
    print(f"WF {shot['id']} built in {time.time() - started:.1f}s", flush=True)
    if job.get("save"):
        scene.frame_set(0)
        bpy.ops.wm.save_as_mainfile(filepath=job["save"])
        return
    out = job["folder"]
    os.makedirs(out, exist_ok=True)
    missing = [frame for frame in job["frames"] if not os.path.exists(plate(out, frame))]
    if missing and quality["engine"] == "cycles":
        finish.warm_up(scene, out)
    for count, frame in enumerate(missing, 1):
        began = time.time()
        # A partial name, so an interrupted write is never mistaken for a plate.
        partial = os.path.join(out, f"partial-{frame:04d}.png")
        finish.still(scene, partial, frame)
        os.replace(partial, plate(out, frame))
        if count % 15 == 0 or count == len(missing) or quality["percent"] == 100:
            print(f"WF {shot['id']} {count}/{len(missing)} {time.time() - began:.1f}s", flush=True)


def plate(folder, frame):
    return os.path.join(folder, f"{frame:04d}.png")
