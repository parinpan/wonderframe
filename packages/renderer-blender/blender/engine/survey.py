"""Measures what the camera will see, without rendering: where things are, how big, how hidden."""

import time
from pathlib import Path
from typing import Any

from . import rendering
from .calibration import calibrate
from .files import write_json
from .ledger import Ledger
from .shot import Shot
from .sightlines import SightLines
from .stage import Stage

FRAMES_BETWEEN_SIGHTINGS = 4


def main(job: dict[str, Any], started: float) -> None:
    """Build the shot and write down what its camera sees."""
    ledger = Ledger(job["root"], job["dependencies"])
    shot, out = Shot.from_plan(job["shot"]), Path(job["out"])
    stage = Stage(rendering.new_scene(shot), shot, job["profile"])
    ledger.check()
    result = {"shot": shot.id, **_look_through(stage)}
    if job["calibrate"]:
        result["calibration"] = calibrate(stage, out.parent)
    write_json(out, {**result, "seconds": round(time.time() - started, 2)})


def _look_through(stage: Stage) -> dict[str, Any]:
    shot, view = stage.shot, SightLines(stage)
    anchors: dict[str, list] = {target: [] for target in shot.watch}
    hidden: dict[str, list] = {target: [] for target in shot.watch}
    for frame in range(shot.frames):
        stage.scene.frame_set(frame)
        is_sighting = frame % FRAMES_BETWEEN_SIGHTINGS == 0 or frame == shot.last_frame
        for target in shot.watch:
            box = view.box(target)
            anchors[target].append(box and [round(edge, 1) for edge in box])
            if is_sighting:
                hidden[target].append([frame, round(view.hidden_share(target), 3)])
    return {"anchors": anchors, "hidden": hidden}
