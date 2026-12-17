"""Renders frames of one shot: plates, style stills, storyboard panels, or a .blend to open."""

import time
from typing import Any

import bpy

from . import rendering
from .ledger import Ledger
from .look import Told
from .progress import say
from .publishing import Publisher
from .rendering import Quality
from .shot import Shot
from .stage import Stage

FRAMES_BETWEEN_REPORTS = 15


def main(job: dict[str, Any], started: float) -> None:
    """Build the shot, then render the frames asked for or save it to open."""
    ledger = Ledger(job["dependencies"])
    shot, quality = Shot.from_plan(job["shot"]), Quality(**job["quality"])
    scene = _build(shot, quality, job["look"])
    ledger.check()
    say(f"{shot.id} built in {time.time() - started:.1f}s")
    if "save" in job:
        scene.frame_set(0)
        bpy.ops.file.pack_all()  # the files it was built from are private copies, and will go
        bpy.ops.wm.save_as_mainfile(filepath=job["save"])
    else:
        _render(scene, shot, quality, Publisher(job["folder"], job["work"]), job["frames"])


def _build(shot: Shot, quality: Quality, look: Told) -> bpy.types.Scene:
    scene = rendering.new_scene(shot, quality.percent)
    stage = Stage(scene, shot, look)
    if quality.engine == "workbench":
        rendering.use_workbench(scene)
    else:
        rendering.use_cycles(scene, quality.samples)
        rendering.apply_grade(scene, stage.look.grade)
    return scene


def _render(scene: bpy.types.Scene, shot: Shot, quality: Quality, publisher: Publisher, frames: list[int]) -> None:
    if quality.engine == "cycles":
        rendering.warm_up(scene, publisher.work)
    for count, frame in enumerate(frames, 1):
        began = time.time()
        name = f"{frame:04d}.png"
        draft = publisher.draft(name)
        rendering.render_still(scene, draft, frame)
        publisher.publish(draft, name)
        if count % FRAMES_BETWEEN_REPORTS == 0 or count == len(frames) or quality.percent == 100:
            say(f"{shot.id} {count}/{len(frames)} {time.time() - began:.1f}s")
