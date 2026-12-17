"""Says where parts of a shot are on every frame, for whatever follows them. Nothing is rendered."""

from typing import Any

from . import rendering
from .files import write_json
from .ledger import Ledger
from .publishing import Publisher
from .shot import Shot
from .stage import Stage
from .values import Tuning


def main(job: dict[str, Any], _started: float) -> None:
    """Build the shot, and write down the middle of each part that was asked for."""
    ledger = Ledger(job["dependencies"])
    shot, publisher = Shot.from_plan(job["shot"]), Publisher(job["folder"], job["work"])
    stage = Stage(rendering.new_scene(shot), shot, job)
    ledger.check()
    tracks: dict[str, list[list[float]]] = {name: [] for name in job["targets"]}
    for frame in shot.keyed_frames:
        stage.scene.frame_set(frame)
        for target, track in zip(job["targets"].values(), tracks.values(), strict=True):
            track.append([round(value, Tuning.PLACE_DECIMALS) for value in stage.cast.place(**target)])
    draft = publisher.draft(job["name"])
    write_json(draft, tracks)
    publisher.publish(draft, job["name"])
