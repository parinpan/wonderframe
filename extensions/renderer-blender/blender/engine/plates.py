"""Renders frames of one shot: plates, style stills, storyboard panels, or a .blend to open."""

import time
from typing import Any

import bpy

from . import rendering
from .ledger import Ledger
from .progress import say
from .publishing import Publisher
from .rendering import Quality
from .shot import Shot
from .stage import Stage
from .values import Technical, Tuning


def main(job: dict[str, Any], started: float) -> None:
    """Build the shot, then render the frames asked for or save it to open."""
    ledger = Ledger(job["dependencies"])
    shot, quality = Shot.from_plan(job["shot"]), Quality(**job["quality"])
    scene = _build(shot, quality, job)
    ledger.check()
    say(f"{shot.id} built in {time.time() - started:.1f}s")
    if "save" in job:
        scene.frame_set(0)
        _pack()
        bpy.ops.wm.save_as_mainfile(filepath=job["save"])
    else:
        _render(scene, shot, quality, Publisher(job["folder"], job["work"]), job["frames"])


def _pack() -> None:
    """Put every picture into the scene: the files are private copies, and will go, and maps were never in one."""
    bpy.ops.file.pack_all()
    for image in bpy.data.images:
        if image.is_dirty:
            image.pack()


def _build(shot: Shot, quality: Quality, job: dict[str, Any]) -> bpy.types.Scene:
    scene = rendering.new_scene(shot, quality.percent)
    stage = Stage(scene, shot, job)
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
        is_final = quality.percent == Technical.FULL_PERCENT
        if count % Tuning.FRAMES_BETWEEN_REPORTS == 0 or count == len(frames) or is_final:
            say(f"{shot.id} {count}/{len(frames)} {time.time() - began:.1f}s")
