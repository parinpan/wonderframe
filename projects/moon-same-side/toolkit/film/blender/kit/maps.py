"""Turns measured source data into equirectangular maps. Results are cached by content."""

import hashlib
import json
from pathlib import Path

import bpy
import numpy as np

PACKAGE = Path(__file__).resolve().parents[2]
SOURCES, CACHE = PACKAGE / "sources", PACKAGE / "cache"


def read(path, channel=0):
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    pixels = np.empty(width * height * image.channels, np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(height, width, image.channels)[:, :, channel].astype(np.float64)


def write(path, *channels):
    height, width = channels[0].shape
    image = bpy.data.images.new(path.stem, width, height, float_buffer=True, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    rgba = np.ones((height, width, 4), np.float32)
    for index, channel in enumerate(channels):
        rgba[:, :, index] = channel
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw, image.file_format = str(path), "OPEN_EXR"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save()


def sample(grid, lons, lats):
    """Bilinear lookup, south row first, centred on 0 degrees longitude."""
    height, width = grid.shape
    x = (np.asarray(lons) + 180) / 360 * width - 0.5
    y = np.clip((np.asarray(lats) + 90) / 180 * height - 0.5, 0, height - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy, y1 = x - x0, y - y0, np.minimum(y0 + 1, height - 1)
    low = grid[y0, x0 % width] * (1 - fx) + grid[y0, (x0 + 1) % width] * fx
    high = grid[y1, x0 % width] * (1 - fx) + grid[y1, (x0 + 1) % width] * fx
    return low * (1 - fy) + high * fy


def rasterise(filename, width, height):
    """Fill GeoJSON polygons by even-odd crossings, so lakes and inland seas stay open."""
    toggles = np.zeros((height, width + 1), np.int32)
    for feature in json.loads((SOURCES / filename).read_text())["features"]:
        shape = feature["geometry"]
        polygons = shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]]
        for ring in (ring for polygon in polygons for ring in polygon):
            points = np.asarray(ring, float)[:, :2]
            x = (points[:, 0] + 180) / 360 * width
            y = (points[:, 1] + 90) / 180 * height - 0.5
            for x0, y0, x1, y1 in zip(x[:-1], y[:-1], x[1:], y[1:]):
                if y0 == y1:
                    continue
                low, high = sorted((y0, y1))
                rows = np.arange(max(0, int(np.ceil(low))), min(height, int(np.ceil(high))))
                columns = np.clip(np.round(x0 + (rows - y0) / (y1 - y0) * (x1 - x0)), 0, width).astype(int)
                np.add.at(toggles, (rows, columns), 1)
    return (np.cumsum(toggles, axis=1)[:, :width] % 2).astype(np.float64)


def spherical_blur(grid, degrees):
    """Blur by a true distance on the globe: wider in longitude near the poles."""
    height, width = grid.shape
    latitudes = (np.arange(height) + 0.5) / height * 180 - 90
    sigma = np.clip(degrees / np.maximum(np.cos(np.radians(latitudes)), 0.02), 0, 90) / 360 * width
    frequency = np.fft.rfftfreq(width)
    grid = np.fft.irfft(np.fft.rfft(grid, axis=1) * np.exp(-2 * (np.pi * frequency * sigma[:, None]) ** 2), width, axis=1)
    doubled = np.concatenate([grid, grid[::-1]], axis=0)
    vertical = np.exp(-2 * (np.pi * np.fft.rfftfreq(2 * height) * degrees / 180 * height) ** 2)
    return np.fft.irfft(np.fft.rfft(doubled, axis=0) * vertical[:, None], 2 * height, axis=0)[:height]


def smoothstep(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def earth_maps(width=5760):
    """R: sculpted land height, G: shallow-water glow, B: permanent ice."""
    names = ("ne_50m_land.geojson", "ne_50m_glaciated_areas.geojson")
    key = hashlib.sha256(b"".join((SOURCES / n).read_bytes() for n in names) + Path(__file__).read_bytes()).hexdigest()[:12]
    path = CACHE / f"earth-{width}-{key}.exr"
    if not path.exists():
        land, ice = (rasterise(name, width, width // 2) for name in names)
        near, wide = spherical_blur(land, 0.18), spherical_blur(land, 1.5)
        height = 0.55 * smoothstep(0.35, 0.65, near) + 0.45 * smoothstep(0.5, 1.0, wide) * near
        shoal = np.clip(wide * 1.9, 0, 1) * (1 - near)
        write(path, height, shoal, smoothstep(0.3, 0.7, spherical_blur(ice, 0.25)))
    return path
