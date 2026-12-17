"""Whether a map lies the right way round on a ball: in its shape, in its colour, and in both at once."""

import math

import bpy
import numpy as np
from mathutils import Vector

from engine import globe
from engine.fields import Kept, Mapped, Near
from trial import brightness, glow, near

# One bright patch, so that any mirror or turn would move it: 90 east and 45 north.
EAST, NORTH = 90, 45


def _towards(east: float, north: float) -> Vector:
    around, up = math.radians(east), math.radians(north)
    return Vector((math.cos(up) * math.cos(around), math.cos(up) * math.sin(around), math.sin(up)))


ELSEWHERE = [(-EAST, NORTH), (EAST, -NORTH), (-EAST, -NORTH), (0, NORTH), (180, NORTH)]


def _patch() -> np.ndarray:
    grid = np.zeros((90, 180))
    grid[(NORTH + 90) // 2 - 8 : (NORTH + 90) // 2 + 8, (EAST + 180) // 2 - 8 : (EAST + 180) // 2 + 8] = 1
    return grid


def check_a_map_shapes_a_ball_where_it_says() -> None:
    ball = globe.Globe(72)
    radii = 1 + globe.sample(_patch(), ball)
    solid = ball.solid("Ball", radii, glow(0))
    farthest = max(solid.data.vertices, key=lambda point: point.co.length).co
    near(farthest.length, 2, 0.001)
    near(farthest.normalized().dot(_towards(EAST, NORTH)), 1, 0.05)
    lows = [point.co for point in solid.data.vertices if point.co.length < 1.001]
    assert all(any(point.normalized().dot(_towards(*place)) > 0.999 for point in lows) for place in ELSEWHERE)


def check_every_face_looks_outwards() -> None:
    solid = globe.Globe(24).solid("Ball", 1, glow(0))
    assert all(face.normal.dot(face.center) > 0 for face in solid.data.polygons)


def check_a_map_colours_a_ball_where_it_shapes_it() -> None:
    chart = globe.draw("patch", lambda: (_patch(), 1 - _patch(), _patch() * 0))
    globe.Globe(72).solid("Ball", 1, glow(Mapped(chart, 0)))
    near(brightness(_towards(EAST, NORTH), 1), 1, 0.01)
    for place in ELSEWHERE:
        near(brightness(_towards(*place), 1), 0, 0.01)


def check_each_channel_of_a_map_is_its_own() -> None:
    chart = globe.draw("patch", lambda: (_patch() * 0, 1 - _patch(), _patch() * 0))
    globe.Globe(72).solid("Ball", 1, glow(Mapped(chart, 1)))
    near(brightness(_towards(EAST, NORTH), 1), 0, 0.01)
    near(brightness(_towards(0, 0), 1), 1, 0.01)


def check_a_map_is_read_as_it_was_drawn() -> None:
    drawn = np.linspace(0, 1, 90 * 180).reshape(90, 180)
    name = globe.draw("slope", lambda: (drawn, drawn * 0, drawn * 0))
    assert np.allclose(globe.read(name), drawn, atol=1e-6)


def check_a_number_kept_with_a_point_is_seen_there() -> None:
    ball = globe.Globe(72)
    solid = ball.solid("Ball", 1, glow(Kept("warmth")))
    globe.keep(solid, "warmth", np.where(ball.longitudes > 0, 0.75, 0.25))
    near(brightness(_towards(EAST, 0), 1), 0.75, 0.01)
    near(brightness(_towards(-EAST, 0), 1), 0.25, 0.01)


def check_a_spot_is_marked_where_it_is_and_fades_out() -> None:
    spot = Near((tuple(_towards(EAST, NORTH)),), reach=0.6, full=0.1)
    globe.Globe(72).solid("Ball", 1, glow(spot))
    near(brightness(_towards(EAST, NORTH), 1), 1, 0.01)
    assert 0.05 < brightness(_towards(EAST, NORTH - 20), 1) < 0.95
    near(brightness(_towards(EAST, NORTH - 60), 1), 0, 0.01)
    assert len(bpy.data.objects) == 1
