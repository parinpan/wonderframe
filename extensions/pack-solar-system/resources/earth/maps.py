"""Maps of Earth, worked out from coastlines. Row 0 is the south pole, and column 0 is 180 degrees west."""

import json
from pathlib import Path

import numpy as np

type Grid = np.ndarray

HERE = Path(__file__).parent
COLUMNS = 5760

# A coast is crisp at this many degrees, and land rises from it over this many.
CRISP, GENTLE, ICY = 0.18, 1.5, 0.25
CLIFF = 0.55  # of the height of land, how much of it is at the coast
SHALLOWS_REACH = 1.9
# Near a pole a blur would otherwise go around more than once.
NARROWEST_PARALLEL, WIDEST_BLUR = 0.02, 90

# Centre east and north, half the width and height in degrees, and how dry. Broad positions of the major drylands:
# their edges are drawn, not surveyed.
DRYLANDS = (
    (8, 23, 27, 9, 1.0),
    (28, 24, 12, 9, 1.0),
    (46, 23, 13, 9, 1.0),
    (60, 31, 12, 7, 0.8),
    (72, 27, 5, 4, 0.7),
    (62, 42, 13, 6, 0.8),
    (84, 39, 11, 5, 0.9),
    (104, 42, 12, 5, 0.8),
    (21, -24, 8, 7, 0.75),
    (45, 6, 7, 6, 0.6),
    (131, -25, 17, 8, 0.9),
    (-112, 34, 8, 8, 0.7),
    (-69, -24, 3, 9, 0.9),
    (-68, -43, 4, 8, 0.6),
)
DRY_WITHIN, DRY_REACH = 0.55, 1.25  # of those halves

# A map is blurred this many rows or columns at a time, which takes a tenth of the memory.
STRIP = 256


def land_and_ice() -> tuple[Grid, Grid, Grid]:
    """Work out how high land is, how near the sea is to a coast, and where ice is."""
    land, ice = (_filled(HERE / name) for name in ("land.geojson", "ice.geojson"))
    near, wide = _blurred(land, CRISP), _blurred(land, GENTLE)
    height = CLIFF * _eased(0.35, 0.65, near) + (1 - CLIFF) * _eased(0.5, 1.0, wide) * near
    shallows = np.clip(wide * SHALLOWS_REACH, 0, 1) * (1 - near)
    return height, shallows, _eased(0.3, 0.7, _blurred(ice, ICY))


def dryness(longitudes: Grid, latitudes: Grid) -> Grid:
    """Say how dry each of these places is."""
    driest = np.zeros(len(longitudes))
    for east, north, width, height, strength in DRYLANDS:
        distance = np.hypot((longitudes - east) / width, (latitudes - north) / height)
        driest = np.maximum(driest, strength * (1 - _eased(DRY_WITHIN, DRY_REACH, distance)))
    return driest


def _filled(file: Path) -> Grid:
    """Fill outlines by counting how many are crossed on the way east, so that lakes and inland seas stay open."""
    width, height = COLUMNS, COLUMNS // 2
    # Only odd or even matters, so it does not matter that the count starts again after 255.
    crossings = np.zeros((height, width + 1), np.uint8)
    for outline in _outlines(json.loads(file.read_text())):
        x = (outline[:, 0] + 180) / 360 * width
        y = (outline[:, 1] + 90) / 180 * height - 0.5
        for x0, y0, x1, y1 in zip(x[:-1], y[:-1], x[1:], y[1:], strict=True):
            if y0 == y1:
                continue
            low, high = sorted((y0, y1))
            rows = np.arange(max(0, int(np.ceil(low))), min(height, int(np.ceil(high))))
            columns = np.clip(np.round(x0 + (rows - y0) / (y1 - y0) * (x1 - x0)), 0, width).astype(int)
            np.add.at(crossings, (rows, columns), 1)
    return (np.cumsum(crossings, axis=1, dtype=np.uint8)[:, :width] % 2).astype(np.float32)


def _outlines(told: dict) -> list[Grid]:
    shapes = [feature["geometry"] for feature in told["features"]]
    polygons = [
        polygon
        for shape in shapes
        for polygon in (shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]])
    ]
    return [np.asarray(ring, float)[:, :2] for polygon in polygons for ring in polygon]


def _blurred(grid: Grid, degrees: float) -> Grid:
    """Blur by a true distance on the ground, which is more degrees of longitude near the poles."""
    height, width = grid.shape
    latitudes = (np.arange(height) + 0.5) / height * 180 - 90
    parallels = np.maximum(np.cos(np.radians(latitudes)), NARROWEST_PARALLEL)
    spread = np.clip(degrees / parallels, 0, WIDEST_BLUR) / 360 * width
    blurred = np.empty_like(grid)
    for start in range(0, height, STRIP):
        rows = slice(start, start + STRIP)
        blurred[rows] = _smooth(grid[rows], spread[rows, None])
    for start in range(0, width, STRIP):
        columns = slice(start, start + STRIP)
        # Over a pole, a meridian goes on down the other side.
        around = np.concatenate([blurred[:, columns], blurred[::-1, columns]]).T
        blurred[:, columns] = _smooth(around, degrees / 180 * height).T[:height]
    return blurred


def _smooth(lines: Grid, spread: Grid | float) -> Grid:
    """Blur lines that join up at their ends, each by so many of its points."""
    length = lines.shape[1]
    kept = np.exp(-2 * (np.pi * np.fft.rfftfreq(length) * spread) ** 2).astype(np.float32)
    return np.fft.irfft(np.fft.rfft(lines, axis=1) * kept, length, axis=1)


def _eased(low: float, high: float, value: Grid) -> Grid:
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)
