"""Renders one shot for a long time, to see whether memory or frame time creeps up."""

import os
import subprocess
import time
from pathlib import Path
from statistics import fmean
from typing import Any

import bpy

from . import rendering
from .files import write_json
from .rendering import Quality
from .shot import Shot
from .stage import Stage

FRAMES_COMPARED = 5
FRAMES_BETWEEN_WEIGHINGS = 50
KILOBYTES_IN_GB = 1e6


def main(job: dict[str, Any], _started: float) -> None:
    """Go round the shot until enough frames are drawn, then draw the first few again."""
    shot, quality = Shot.from_plan(job["shot"]), Quality(**job["quality"])
    scene = rendering.new_scene(shot, quality.percent)
    stage = Stage(scene, shot, job["look"])
    rendering.use_cycles(scene, quality.samples)
    rendering.apply_grade(scene, stage.look.grade)
    write_json(Path(job["out"]), _endure(scene, shot, Path(job["folder"]) / "timed.png", job["count"]))


def _endure(scene: bpy.types.Scene, shot: Shot, path: Path, count: int) -> dict[str, Any]:
    rendering.render_still(scene, path, shot.last_frame)
    seconds, memory = [], []
    for index in range(count):
        began = time.time()
        rendering.render_still(scene, path, index % shot.frames)
        seconds.append(time.time() - began)
        if index % FRAMES_BETWEEN_WEIGHINGS == 0 or index == count - 1:
            memory.append([index, round(_memory_in_use(), 3)])
    again = []
    # The same frames as at the start, so that a busier end of the shot does not look like slowing down.
    for frame in range(FRAMES_COMPARED):
        began = time.time()
        rendering.render_still(scene, path, frame)
        again.append(time.time() - began)
    return {
        "frames": count,
        "frame": round(fmean(seconds), 3),
        "slowdown": round(fmean(again) / fmean(seconds[:FRAMES_COMPARED]), 3),
        "memoryGb": memory,
    }


def _memory_in_use() -> float:
    """Gigabytes held now. Python's own measure only knows the peak."""
    asked = subprocess.run(["ps", "-o", "rss=", "-p", str(os.getpid())], capture_output=True, check=True, text=True)
    return int(asked.stdout) / KILOBYTES_IN_GB
