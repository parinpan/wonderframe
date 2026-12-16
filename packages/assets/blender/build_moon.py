"""Moon: LOLA relief and LROC brightness on a 0.8 degree globe."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np
import wonderframe as wf

COLUMNS, ROWS = 450, 225
RELIEF_EXAGGERATION = 5.0
# Encoding of ldem_4_uint.tif: half-metres above a 1727.4 km sphere.
LOLA_METRES_PER_STEP = 0.5
LOLA_OFFSET_METRES = 10_000.0
BAND_COUNT = 5
BAND_SOFTNESS = 0.45


def read_map(filename):
    image = bpy.data.images.load(str(wf.SOURCES / filename))
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    pixels = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(height, width, image.channels)[:, :, 0].astype(np.float64)


def sample(grid, lons, lats):
    """Bilinear lookup in an equirectangular map centred on 0 degrees, south row first."""
    height, width = grid.shape
    x = (lons + 180.0) / 360.0 * width - 0.5
    y = np.clip((lats + 90.0) / 180.0 * height - 0.5, 0, height - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    y1 = np.minimum(y0 + 1, height - 1)
    lower = grid[y0, x0 % width] * (1 - fx) + grid[y0, (x0 + 1) % width] * fx
    upper = grid[y1, x0 % width] * (1 - fx) + grid[y1, (x0 + 1) % width] * fx
    return lower * (1 - fy) + upper * fy


def band(brightness):
    """Group brightness into soft steps: graphic, but still the real pattern."""
    low, high = np.percentile(brightness, [2, 98])
    scaled = np.clip((brightness - low) / (high - low), 0, 1) * BAND_COUNT
    step = np.floor(scaled)
    within = np.clip((scaled - step - 0.5) / BAND_SOFTNESS + 0.5, 0, 1)
    return np.clip((step + within * within * (3 - 2 * within)) / BAND_COUNT, 0, 1)


def build():
    manifest = wf.start("moon")
    lons, lats, faces = wf.globe_grid(COLUMNS, ROWS)

    elevation_m = sample(read_map("ldem_4_uint.tif"), lons, lats) * 65535 * LOLA_METRES_PER_STEP - LOLA_OFFSET_METRES
    radii = wf.km_to_units(manifest, manifest["radiiKm"]["mean"] + RELIEF_EXAGGERATION * elevation_m / 1000.0)
    vertices = wf.lonlat_to_unit(lons, lats) * radii[:, None]

    root = wf.empty("Moon")
    surface = wf.mesh_object("Surface", vertices, faces, "regolith")
    surface.parent = root

    shade = 0.34 + 0.66 * band(sample(read_map("lroc_color_poles_2k.tif"), lons, lats))
    colours = surface.data.color_attributes.new("Brightness", "FLOAT_COLOR", "POINT")
    rgba = np.ones((len(vertices), 4), np.float32)
    rgba[:, :3] = shade[:, None]
    colours.data.foreach_set("color", rgba.ravel())
    surface.data.color_attributes.active_color = colours

    near_side = wf.km_to_units(manifest, manifest["radiiKm"]["mean"])
    wf.empty("NearSide", (near_side, 0, 0), root)
    wf.export(manifest)


wf.fail_loudly(build)
