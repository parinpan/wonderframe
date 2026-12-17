"""Measures what the camera will see, without rendering: where things are, how big, how hidden."""

import time
from typing import Any

from . import rendering
from .calibration import calibrate
from .files import write_json
from .ledger import Ledger
from .publishing import Publisher
from .shot import Shot
from .sightlines import SightLines
from .stage import Stage

FRAMES_BETWEEN_SIGHTINGS = 4


def main(job: dict[str, Any], started: float) -> None:
    """Build the shot and write down what its camera sees."""
    ledger = Ledger(job["dependencies"])
    shot, publisher = Shot.from_plan(job["shot"]), Publisher(job["folder"], job["work"])
    stage = Stage(rendering.new_scene(shot), shot, job["look"])
    ledger.check()
    result = {"shot": shot.id, **_look_through(stage)}
    if job["calibrate"]:
        result["calibration"] = calibrate(stage, publisher.work)
    draft = publisher.draft(job["name"])
    write_json(draft, {**result, "seconds": round(time.time() - started, 2)})
    publisher.publish(draft, job["name"])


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
