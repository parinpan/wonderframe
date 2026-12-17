"""Times the phases of a frame by turning them off one at a time."""

import json
import resource as usage
import time

import bpy

from . import finish
from .stage import Stage


def main(job, started):
    shot, quality = job["shot"], job["quality"]
    ready = time.time()
    scene = finish.new_scene(shot["size"], shot["fps"], quality["percent"])
    stage = Stage(scene, shot, job["profile"])
    finish.cycles(scene, quality["samples"])
    finish.bloom(scene, stage.look.bloom)
    built = time.time() - ready
    with open(job["out"], "w") as out:
        json.dump({"build": round(built, 3), **phases(scene, job["folder"], job["frames"])}, out)


def phases(scene, folder, frames):
    c = scene.cycles
    samples = c.samples

    def average(label):
        # Cycles rebuilds once after a setting changes. That cost is not part of a frame.
        finish.still(scene, f"{folder}/{label}.png", frames[0] - 1)
        times = []
        for frame in frames:
            began = time.time()
            finish.still(scene, f"{folder}/{label}.png", frame)
            times.append(time.time() - began)
        return sum(times) / len(times)

    began = time.time()
    finish.warm_up(scene, folder)
    first = time.time() - began
    full = average("full")
    c.samples = 1
    one = average("one")
    c.use_denoising = False
    bare = average("bare")
    c.use_denoising, c.samples = True, samples
    return {
        "warmUp": round(first, 3), "frame": round(full, 3), "trace": round(full - one, 3),
        "denoise": round(one - bare, 3), "syncAndSave": round(bare, 3),
        "peakMemoryGb": round(usage.getrusage(usage.RUSAGE_SELF).ru_maxrss / 1e9, 2),
    }
