"""Soft flat strips, which Pip's brows, braids, scarf and sleeves are made of."""

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from engine import geometry as g

UPWARDS, FORWARDS = (0, 0, 1), (0, 1, 0)


@dataclass(frozen=True)
class Cut:
    """How a strip is made: how wide at each point of its path, how thick, how round, and which way it faces."""

    half_widths: Sequence[float]
    depth: float
    sides: int = 14
    face: g.Point = FORWARDS


@dataclass(frozen=True)
class Strip:
    """What was made, and how far along it each of its points is, from 0 to 1."""

    solid: g.Solid
    along: np.ndarray


def strip(name: str, path: Sequence[g.Point], cut: Cut, material: g.Material) -> Strip:
    """Make a flattened tube with rounded ends, as a mesh, so that a skeleton can bend it."""
    path = np.array(path, float)
    steps, sides = len(path), cut.sides
    tangents = _unit(np.gradient(path, axis=0))
    across = _unit(np.cross(tangents, np.array(cut.face, float)))
    through = np.cross(across, tangents)
    widths, depths = (np.asarray(size) * _caps(path, cut.depth) for size in (cut.half_widths, cut.depth))
    points = [
        path[step] + across[step] * math.cos(angle) * widths[step] + through[step] * math.sin(angle) * depths[step]
        for step in range(steps)
        for angle in np.arange(sides) * 2 * np.pi / sides
    ]
    ends = [tuple(range(sides))[::-1], tuple((steps - 1) * sides + side for side in range(sides))]
    solid = g.mesh(name, points, g.bands(steps, sides) + ends, material)
    g.face_outwards(solid)
    return Strip(solid, np.repeat(np.arange(steps) / (steps - 1), sides))


def _unit(vectors: np.ndarray) -> np.ndarray:
    return vectors / np.linalg.norm(vectors, axis=1, keepdims=True)


def _caps(path: np.ndarray, depth: float) -> np.ndarray:
    """How full a strip is at each point, so that both ends are round."""
    lengths = np.linalg.norm(np.diff(path, axis=0), axis=1)
    reach = np.concatenate([[0], np.cumsum(lengths)])
    from_end = np.minimum(reach, reach[-1] - reach) / depth
    return np.sqrt(np.clip(1 - np.clip(1 - from_end, 0, 1) ** 2, 0.04, 1))
