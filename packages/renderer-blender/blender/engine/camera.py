"""The camera: where each view stands, and how it travels between them."""

import math
from dataclasses import dataclass
from typing import Self

import bpy
from mathutils import Quaternion, Vector

from .cast import Cast
from .motion import clamp, settle
from .shot import CameraMove, Shot

SENSOR_HEIGHT = 36
FARTHEST = 500
APERTURE_BLADES = 9
FRAMES_BETWEEN_LOOKS = 5
FITTING_STEPS = 24
FIRST_DISTANCE = 10


@dataclass(frozen=True)
class Framing:
    """How a profile looks at a subject."""

    around: float  # degrees
    above: float  # degrees
    focal: float
    fstop: float
    fill: float  # the share of the picture area the subject takes

    @property
    def away(self) -> Vector:
        """The direction from the subject back to the camera."""
        around, above = math.radians(self.around), math.radians(self.above)
        return Vector((math.sin(around) * math.cos(above), -math.cos(around) * math.cos(above), math.sin(above)))


@dataclass(frozen=True)
class View:
    """One place to stand, with its lens."""

    place: Vector
    turn: Quaternion
    focal: float
    fstop: float

    def towards(self, other: Self, share: float) -> "View":
        """Part of the way to another view."""
        return View(
            self.place.lerp(other.place, share),
            self.turn.slerp(other.turn, share),
            self.focal + (other.focal - self.focal) * share,
            self.fstop + (other.fstop - self.fstop) * share,
        )


class Camera:
    """The shot's one camera. It frames subjects by where they end up, not where they begin."""

    def __init__(self, scene: bpy.types.Scene, shot: Shot) -> None:
        self.scene, self.shot = scene, shot
        self.lens = bpy.data.cameras.new("Camera")
        self.body = bpy.data.objects.new("Camera", self.lens)
        scene.collection.objects.link(self.body)
        scene.camera = self.body
        self.body.rotation_mode = "QUATERNION"
        self.lens.sensor_fit, self.lens.sensor_height, self.lens.clip_end = "VERTICAL", SENSOR_HEIGHT, FARTHEST
        self.lens.dof.use_dof, self.lens.dof.aperture_blades = True, APERTURE_BLADES
        self.views: list[tuple[CameraMove, View]] = []

    def plan(self, cast: Cast, framings: dict[str, Framing]) -> None:
        """Open on the subject as it stands. Later views leave room for all it will do while they last."""
        moves = self.shot.camera
        leaving = [*(move.frame for move in moves[1:]), self.shot.last_frame]
        for move, leaves in zip(moves, leaving, strict=True):
            is_opening = not self.views
            arrival = min(move.frame + move.length, self.shot.last_frame)
            frames = (0,) if is_opening else range(arrival, leaves + 1, FRAMES_BETWEEN_LOOKS)
            corners = []
            for frame in frames:
                self.scene.frame_set(frame)
                corners += cast.corners(move.on)
            self.views.append((move, self._frame_up(corners, framings[move.framing])))

    def key(self, frame: int, look_at: Vector, creep: float) -> None:
        """Place the camera on a frame, focused on what the viewer should see."""
        view = self._view_at(frame)
        share = creep * clamp((frame + 1) / (self.shot.frames + 2))
        place = view.place.lerp(look_at, share)
        body, lens = self.body, self.lens
        body.location, body.rotation_quaternion = place, view.turn
        lens.lens, lens.dof.aperture_fstop = view.focal, view.fstop
        lens.dof.focus_distance = -(view.turn.inverted() @ (look_at - place)).z
        body.keyframe_insert("location", frame=frame)
        body.keyframe_insert("rotation_quaternion", frame=frame)
        lens.keyframe_insert("lens", frame=frame)
        lens.dof.keyframe_insert("focus_distance", frame=frame)
        lens.dof.keyframe_insert("aperture_fstop", frame=frame)

    def _view_at(self, frame: int) -> View:
        (_, view), *later = self.views
        for move, target in later:
            view = view.towards(target, settle(frame, move.frame, move.length))
        return view

    def _frame_up(self, corners: list[Vector], framing: Framing) -> View:
        """Move back until the subject fills its share of the picture area, then centre it there."""
        size, area = self.shot.size, self.shot.picture_area
        # Image-plane units: half the frame's height is the tangent of half the vertical angle.
        pixels_per_unit = size.height / 2 / (SENSOR_HEIGHT / 2 / framing.focal)
        wanted = Vector((area.left + area.width / 2 - size.width / 2, size.height / 2 - area.top - area.height / 2))
        wanted /= pixels_per_unit
        fit = Vector((area.width, area.height)) * framing.fill / pixels_per_unit

        away = framing.away
        turn = (-away).to_track_quat("-Z", "Y")
        centre = sum(corners, Vector()) / len(corners)
        place = centre + away * FIRST_DISTANCE
        for _ in range(FITTING_STEPS):
            low, high = _extent(corners, place, turn)
            depth = -(turn.inverted() @ (centre - place)).z
            grow = max((high.x - low.x) / fit.x, (high.y - low.y) / fit.y)
            shift = ((low + high) / 2 - wanted) * depth
            place = place + turn @ Vector((shift.x, shift.y, 0)) + away * depth * (grow - 1)
        return View(place, turn, framing.focal, framing.fstop)


def _extent(corners: list[Vector], place: Vector, turn: Quaternion) -> tuple[Vector, Vector]:
    """Find the lowest and highest points of a subject on the image plane."""
    seen = [turn.inverted() @ (corner - place) for corner in corners]
    across, up = [p.x / -p.z for p in seen], [p.y / -p.z for p in seen]
    return Vector((min(across), min(up))), Vector((max(across), max(up)))
