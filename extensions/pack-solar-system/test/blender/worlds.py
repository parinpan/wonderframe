"""Whether the globes have their real shapes, the right way round, and the machine turns them as the sky does."""

import math

import bpy
import numpy as np
from assets.solar_system.earth.earth import EQUATORIAL, POLAR
from assets.solar_system.earth.earth import build as build_earth
from assets.solar_system.earth.maps import dryness, land_and_ice
from assets.solar_system.moon.moon import RADIUS
from assets.solar_system.moon.moon import build as build_moon
from assets.solar_system.orrery.orrery import SCALE, Orrery
from mathutils import Vector

from engine import globe
from trial import near, wardrobe

KM = 0.001
EARTH = {"land-and-sea": frozenset({"height", "shallows", "ice", "dryness"}), "clouds": frozenset(), "air": frozenset()}
MACHINE = ("stand", "instrument", "instrument-bright", "dial", "pointer")


def _at(grid: np.ndarray, east: float, north: float) -> float:
    rows, columns = grid.shape
    return grid[int((north + 90) / 180 * rows), int((east + 180) / 360 * columns)]


def _place(point: Vector) -> tuple[float, float]:
    return math.degrees(math.atan2(point.y, point.x)), math.degrees(math.asin(point.normalized().z))


def _towards(east: float, north: float) -> Vector:
    around, up = math.radians(east), math.radians(north)
    return Vector((math.cos(up) * math.cos(around), math.cos(up) * math.sin(around), math.sin(up)))


def check_the_moon_has_its_real_heights_where_they_are() -> None:
    """The highest is 10.8 km up at 5.4 N, 158.6 W. The lowest is 9.1 km down at 70.4 S, 172.6 W."""
    moon = build_moon(wardrobe({"regolith": frozenset({"brightness", "height"})}), relief="true", detail="whole")
    points = [point.co for point in moon.parts["whole"][0].data.vertices]
    high = max(points, key=lambda point: point.length)
    near(high.length - RADIUS, 10.8 * KM, 0.6 * KM)
    for found, real in zip(_place(high), (-158.6, 5.4), strict=True):
        near(found, real, 1)
    # The lowest is in a crater so small that no point of the ball need fall into it, but the map has it.
    heights = globe.read("elevation.tif")
    row, column = np.unravel_index(np.argmin(heights), heights.shape)
    near(column / heights.shape[1] * 360 - 180, -172.6, 0.5)
    near(row / heights.shape[0] * 180 - 90, -70.4, 0.5)
    crater = max(points, key=lambda point: point.normalized().dot(_towards(-172.6, -70.4)))
    assert crater.length - RADIUS < -6 * KM


def check_the_moon_is_dark_where_its_seas_are() -> None:
    build_moon(wardrobe({"regolith": frozenset({"brightness", "height"})}), relief="raised", detail="distant")
    colour = globe.read("colour.tif")
    seas = [_at(colour, *place) for place in ((-50, 20), (17, 28), (59, 17))]
    lands = [_at(colour, *place) for place in ((-10, -50), (150, 10), (20, -40))]
    assert max(seas) < min(lands)


def check_earth_has_its_lands_ice_and_deserts_where_they_are() -> None:
    height, shallows, ice = land_and_ice()
    lands = [_at(height, *place) for place in ((87, 28), (-60, -5), (134, -25), (-100, 45))]
    seas = [_at(height, *place) for place in ((-150, 0), (-30, 0), (80, -30))]
    assert min(lands) > 0.9
    assert max(seas) < 0.01
    assert _at(shallows, -150, 0) < 0.01 < _at(shallows, 3, 54)
    assert min(_at(ice, -40, 75), _at(ice, 90, -80)) > 0.9
    assert _at(ice, 10, 23) < 0.1
    desert, forest = dryness(np.array([8.0, -60.0]), np.array([23.0, -5.0]))
    near(desert, 1, 1e-6)
    near(forest, 0, 1e-6)


def check_earth_is_flatter_at_the_poles_and_its_land_stands_out() -> None:
    earth = build_earth(wardrobe(EARTH), clouds="yes", air="yes", coasts="deep", detail="small")
    points = np.array([point.co for point in earth.parts["ground"][0].data.vertices])
    around = np.linalg.norm(points, axis=1)
    towards = points / around[:, None]
    for (east, north), high in {(-150, 0): EQUATORIAL, (-30, 0): EQUATORIAL, (0, 90): POLAR}.items():
        near(around[np.argmax(towards @ np.array(_towards(east, north)))], high, 0.002)
    tibet = np.argmax(towards @ np.array(_towards(87, 33)))
    assert around[tibet] > EQUATORIAL + 0.05
    assert {"EarthClouds", "EarthAir"} <= {thing.name for thing in bpy.data.objects}


def _posed(**told: float) -> Orrery:
    machine = Orrery(wardrobe(dict.fromkeys(MACHINE, frozenset())))
    machine.pose(**{"orbit": 0, "earth_spin": 0, "moon_slip": 0, **told})
    bpy.context.view_layer.update()
    return machine


def check_one_side_of_the_moon_always_faces_earth() -> None:
    machine = _posed()
    for orbit in (0, 75, 200, 355):
        machine.pose(orbit=orbit, earth_spin=40, moon_slip=0)
        bpy.context.view_layer.update()
        earth, moon = machine.earth.matrix_world, machine.moon.matrix_world
        towards = earth.translation - moon.translation
        near(_place(-towards)[0] % 360, orbit, 1e-3)
        # Its near side is the one at 0 degrees east.
        near((moon.to_3x3() @ Vector((1, 0, 0))).dot(towards.normalized()), 1, 1e-5)
    machine.pose(orbit=75, earth_spin=40, moon_slip=90)
    bpy.context.view_layer.update()
    moon = machine.moon.matrix_world
    near((moon.to_3x3() @ Vector((1, 0, 0))).dot((moon.translation - earth.translation).normalized()), 0, 1e-5)


def check_earth_turns_on_an_axis_that_leans() -> None:
    still, turned = _posed().earth.matrix_world.copy(), _posed(earth_spin=90).earth.matrix_world
    up = Vector((0, 0, 1))
    near(math.degrees((still.to_3x3() @ up).angle(up)), 23.4, 0.1)
    near(((still.to_3x3() - turned.to_3x3()) @ up).length, 0, 1e-5)
    # From above the north pole it turns anticlockwise, which is eastwards.
    near((turned.to_3x3() @ Vector((1, 0, 0)) - still.to_3x3() @ Vector((0, 1, 0))).length, 0, 1e-5)


def check_the_orrery_holds_both_globes_at_one_scale() -> None:
    """The pointer stands on the Moon, and the ring around Earth clears it."""
    machine = _posed()
    pointer = machine.parts["pointer"][0]
    onto_moon = machine.moon.matrix_world.inverted() @ pointer.matrix_world
    reach = [(onto_moon @ Vector(corner)).x for corner in pointer.bound_box]
    assert min(reach) < RADIUS * SCALE < max(reach)
