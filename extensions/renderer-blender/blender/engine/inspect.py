"""Builds one resource by itself, holds it to its definition, and measures how high it is at each spot."""

from typing import Any

import bpy
from mathutils import Vector

from . import rendering
from .files import write_json
from .ledger import Ledger
from .look import Look
from .publishing import Publisher
from .resources import read
from .values import Technical, Tuning


def main(job: dict[str, Any], _started: float) -> None:
    """Build it, then look straight down on a grid around the origin."""
    ledger = Ledger(job["dependencies"])
    publisher = Publisher(job["folder"], job["work"])
    scene = rendering.empty_scene()
    product = read(job)[job["id"]].build(Look(scene, job["look"]), job["options"], job["surfaces"])
    ledger.check()
    bpy.context.view_layer.update()
    draft = publisher.draft(job["name"])
    heights = _heights(scene, job["width"], job["depth"])
    write_json(draft, {"heights": heights, "surfaces": sorted(product.surfaces), "lamps": sorted(product.lamps)})
    publisher.publish(draft, job["name"])


def _heights(scene: bpy.types.Scene, width: float, depth: float) -> list[float | None]:
    graph = bpy.context.evaluated_depsgraph_get()
    down = Vector((0, 0, -1))
    across = [(step / (Tuning.SPOTS - 1)) - 0.5 for step in range(Tuning.SPOTS)]
    heights = []
    for x in across:
        for y in across:
            is_hit, place, *_ = scene.ray_cast(graph, Vector((x * width, y * depth, Technical.ABOVE_EVERYTHING)), down)
            heights.append(round(place.z, Tuning.SPOT_DECIMALS) if is_hit else None)
    return heights
