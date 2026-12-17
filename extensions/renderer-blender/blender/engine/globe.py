"""Balls with measured surfaces, and maps of them.

A map runs from -180 to 180 degrees east and from the south pole up. 0 degrees is +X, 90 east is +Y, north is +Z.
"""

from collections.abc import Callable
from pathlib import Path

import bpy
import numpy as np

from . import geometry as g
from .values import Technical, Tuning

type Grid = np.ndarray
type Solid = bpy.types.Object


class Globe:
    """The points of a ball, where each stands on a map, and its faces."""

    def __init__(self, columns: int) -> None:
        self.columns, self.rows = columns, columns // 2
        east = Technical.AROUND * np.arange(columns) / columns - Technical.HALF_AROUND
        north = Technical.HALF_AROUND * np.arange(1, self.rows) / self.rows - Technical.QUARTER_AROUND
        poles = [-Technical.QUARTER_AROUND, Technical.QUARTER_AROUND]
        self.longitudes = np.concatenate([np.tile(east, self.rows - 1), [0, 0]])
        self.latitudes = np.concatenate([np.repeat(north, columns), poles])

    def solid(self, name: str, radii: Grid | float, material: g.Material, parent: Solid | None = None) -> Solid:
        """Make the ball, with a radius for each point or one for all. It may have millions of faces."""
        around, up = np.radians(self.longitudes), np.radians(self.latitudes)
        outwards = np.stack([np.cos(up) * np.cos(around), np.cos(up) * np.sin(around), np.sin(up)], axis=1)
        points = outwards * np.broadcast_to(radii, len(outwards))[:, None]
        squares, caps = self._faces()
        data = bpy.data.meshes.new(name)
        corners = np.concatenate([squares.ravel(), caps.ravel()])
        starts = np.concatenate([np.arange(len(faces), dtype=np.int32) * faces.shape[1] for faces in (squares, caps)])
        starts[len(squares) :] += squares.size
        data.vertices.add(len(points))
        data.vertices.foreach_set("co", points.astype(np.float32).ravel())
        data.loops.add(len(corners))
        data.loops.foreach_set("vertex_index", corners)
        data.polygons.add(len(starts))
        data.polygons.foreach_set("loop_start", starts)
        data.update(calc_edges=True)
        return g.dress(name, data, material, parent)

    def _faces(self) -> tuple[Grid, Grid]:
        side = np.arange(self.columns, dtype=np.int32)
        following = (side + 1) % self.columns
        ring = np.arange(self.rows - 2, dtype=np.int32)[:, None] * self.columns
        above = ring + self.columns
        squares = np.stack([ring + side, ring + following, above + following, above + side], axis=-1)
        top, south = (self.rows - 2) * self.columns, (self.rows - 1) * self.columns
        under = np.stack([np.full_like(side, south), following, side], axis=-1)
        over = np.stack([np.full_like(side, south + 1), top + side, top + following], axis=-1)
        return squares.reshape(-1, squares.shape[-1]), np.concatenate([under, over])


def keep(solid: Solid, name: str, values: Grid) -> None:
    """Keep a number with every point of a mesh, for `fields.Kept`."""
    solid.data.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", values.astype(np.float32))


def load(path: Path) -> str:
    """Open a map that holds measurements, not colours, and return its name."""
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = "Non-Color"
    return image.name


def read(name: str) -> Grid:
    """Return the first channel of a map, south row first."""
    image = bpy.data.images[name]
    width, height = image.size
    pixels = np.empty(width * height * image.channels, np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(height, width, image.channels)[:, :, 0].astype(np.float64)


def draw(name: str, make: Callable[[], tuple[Grid, Grid, Grid]]) -> str:
    """Make a map of three channels in memory, once for a scene, and return its name."""
    if name not in bpy.data.images:
        channels = make()
        height, width = channels[0].shape
        image = bpy.data.images.new(name, width, height, float_buffer=True, alpha=False)
        image.colorspace_settings.name = "Non-Color"
        pixels = np.ones((height, width, Technical.CHANNELS), np.float32)
        for index, channel in enumerate(channels):
            pixels[:, :, index] = channel
        image.pixels.foreach_set(pixels.ravel())
    return name


def sample(grid: Grid, globe: Globe) -> Grid:
    """Look a map up at every point of a ball, smoothly between its pixels."""
    strips = range(0, len(globe.longitudes), Tuning.POINTS_AT_ONCE)
    places = ((globe.longitudes[k : k + strips.step], globe.latitudes[k : k + strips.step]) for k in strips)
    return np.concatenate([_look_up(grid, *place) for place in places])


def _look_up(grid: Grid, longitudes: Grid, latitudes: Grid) -> Grid:
    height, width = grid.shape
    x = (longitudes + Technical.HALF_AROUND) / Technical.AROUND * width - 0.5
    y = (latitudes + Technical.QUARTER_AROUND) / Technical.HALF_AROUND * height - 0.5
    y = np.clip(y, 0, height - 1)
    west, south = np.floor(x).astype(int), np.floor(y).astype(int)
    east, north = west + 1, np.minimum(south + 1, height - 1)
    across, up = x - west, y - south
    low = grid[south, west % width] * (1 - across) + grid[south, east % width] * across
    high = grid[north, west % width] * (1 - across) + grid[north, east % width] * across
    return low * (1 - up) + high * up
