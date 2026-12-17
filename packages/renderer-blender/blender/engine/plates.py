"""Renders frames of one shot: plates, style stills, storyboard panels, or a .blend to open."""

import time
from pathlib import Path
from typing import Any

import bpy

from . import rendering
from .ledger import Ledger
from .progress import say
from .rendering import Quality
from .shot import Shot
from .stage import Stage

FRAMES_BETWEEN_REPORTS = 15


def main(job: dict[str, Any], started: float) -> None:
    """Build the shot, then render the frames asked for or save it to open."""
    ledger = Ledger(job["root"], job["dependencies"])
    shot, quality = Shot.from_plan(job["shot"]), Quality(**job["quality"])
    scene = _build(shot, quality, job["profile"])
    ledger.check()
    say(f"{shot.id} built in {time.time() - started:.1f}s")
    if "save" in job:
        scene.frame_set(0)
        bpy.ops.wm.save_as_mainfile(filepath=job["save"])
    else:
        _render(scene, shot, quality, Path(job["folder"]), job["frames"])


def _build(shot: Shot, quality: Quality, profile: str) -> bpy.types.Scene:
    scene = rendering.new_scene(shot, quality.percent)
    stage = Stage(scene, shot, profile)
    if quality.engine == "workbench":
        rendering.use_workbench(scene)
    else:
        rendering.use_cycles(scene, quality.samples)
        rendering.add_bloom(scene, stage.look.bloom)
    return scene


def _render(scene: bpy.types.Scene, shot: Shot, quality: Quality, folder: Path, frames: list[int]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    if quality.engine == "cycles":
        rendering.warm_up(scene, folder)
    for count, frame in enumerate(frames, 1):
        began = time.time()
        name = f"{frame:04d}.png"
        # A partial name, so an interrupted write is never mistaken for a plate.
        partial = folder / f"partial-{name}"
        rendering.render_still(scene, partial, frame)
        partial.replace(folder / name)
        if count % FRAMES_BETWEEN_REPORTS == 0 or count == len(frames) or quality.percent == 100:
            say(f"{shot.id} {count}/{len(frames)} {time.time() - began:.1f}s")
