"""Times the phases of a frame by turning them off one at a time."""

import resource as usage
import time
from collections.abc import Callable
from pathlib import Path
from statistics import fmean
from typing import Any

import bpy

from . import rendering
from .files import tidy, write_json
from .rendering import Quality
from .shot import Shot
from .stage import Stage
from .values import Technical


def main(job: dict[str, Any], _started: float) -> None:
    """Build the shot, time a few frames, and write the results."""
    shot, quality = Shot.from_plan(job["shot"]), Quality(**job["quality"])
    began = time.time()
    scene = rendering.new_scene(shot, quality.percent)
    stage = Stage(scene, shot, job)
    rendering.use_cycles(scene, quality.samples)
    rendering.apply_grade(scene, stage.look.grade)
    build = time.time() - began
    write_json(Path(job["out"]), {"build": tidy(build), **_phases(scene, Path(job["folder"]), job["frames"])})


def _phases(scene: bpy.types.Scene, folder: Path, frames: list[int]) -> dict[str, float]:
    cycles = scene.cycles
    samples = cycles.samples
    warm_up = _seconds(lambda: rendering.warm_up(scene, folder))
    whole = _average(scene, folder, frames)
    cycles.samples = 1
    one_sample = _average(scene, folder, frames)
    cycles.use_denoising = False
    bare = _average(scene, folder, frames)
    cycles.use_denoising, cycles.samples = True, samples
    return {
        "warmUp": tidy(warm_up),
        "frame": tidy(whole),
        "trace": tidy(whole - one_sample),
        "denoise": tidy(one_sample - bare),
        "syncAndSave": tidy(bare),
        "peakMemoryGb": round(usage.getrusage(usage.RUSAGE_SELF).ru_maxrss / Technical.BYTES_IN_GB, 2),
    }


def _average(scene: bpy.types.Scene, folder: Path, frames: list[int]) -> float:
    path = folder / "timed.png"
    # Cycles rebuilds once after a setting changes. That cost is not part of a frame.
    rendering.render_still(scene, path, frames[0] - 1)
    return fmean(_seconds(lambda frame=frame: rendering.render_still(scene, path, frame)) for frame in frames)


def _seconds(work: Callable[[], None]) -> float:
    began = time.time()
    work()
    return time.time() - began
