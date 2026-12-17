"""The camera: where each view stands, and how it travels between them."""

import math
from dataclasses import dataclass, replace
from typing import Self

import bpy
from mathutils import Quaternion, Vector

from .cast import Cast
from .shot import CameraMove, Framing, Shot
from .values import Technical, Tuning


@dataclass(frozen=True)
class Around:
    """How far the camera has left its framing. The stage's `camera.ts` gives the units."""

    orbit: float = 0
    rise: float = 0
    distance: float = 1
    across: float = 0
    up: float = 0
    lens: float = 1


@dataclass(frozen=True)
class View:
    """One place to stand, with its lens."""

    place: Vector
    turn: Quaternion
    focal: float
    fstop: float
    # The middle of what it frames.
    centre: Vector

    def towards(self, other: Self, share: float) -> "View":
        """Part of the way to another view."""
        return View(
            self.place.lerp(other.place, share),
            self.turn.slerp(other.turn, share),
            self.focal + (other.focal - self.focal) * share,
            self.fstop + (other.fstop - self.fstop) * share,
            self.centre.lerp(other.centre, share),
        )

    def moved(self, around: Around, aspect: float) -> "View":
        """Stand elsewhere around the same subject."""
        right = self.turn @ Vector((1, 0, 0))
        swing = Quaternion((0, 0, 1), math.radians(around.orbit)) @ Quaternion(right, math.radians(-around.rise))
        facing, offset = swing @ self.turn, swing @ (self.place - self.centre) * around.distance
        tall = (facing.inverted() @ offset).z * Technical.SENSOR_HEIGHT / self.focal
        shift = facing @ Vector((around.across * tall * aspect, around.up * tall, 0))
        return replace(self, place=self.centre + offset + shift, turn=facing, focal=self.focal * around.lens)


class Camera:
    """The shot's one camera. It frames subjects by where they end up, not where they begin."""

    def __init__(self, scene: bpy.types.Scene, shot: Shot, aperture_blades: int) -> None:
        self.scene, self.shot = scene, shot
        self.lens = bpy.data.cameras.new("Camera")
        self.body = bpy.data.objects.new("Camera", self.lens)
        scene.collection.objects.link(self.body)
        scene.camera = self.body
        self.body.rotation_mode = "QUATERNION"
        self.lens.sensor_fit, self.lens.sensor_height = "VERTICAL", Technical.SENSOR_HEIGHT
        self.lens.dof.use_dof, self.lens.dof.aperture_blades = True, aperture_blades
        self.views: list[tuple[CameraMove, View]] = []

    def plan(self, cast: Cast) -> None:
        """Open on the subject as it stands. Later views leave room for all it will do while they last."""
        moves = self.shot.camera
        leaving = [*(move.frame for move in moves[1:]), self.shot.last_frame]
        for move, leaves in zip(moves, leaving, strict=True):
            is_opening = not self.views
            arrival = min(move.frame + move.length, self.shot.last_frame)
            frames = (0,) if is_opening else range(arrival, leaves + 1, Tuning.FRAMES_BETWEEN_LOOKS)
            corners = []
            for frame in frames:
                self.scene.frame_set(frame)
                corners += cast.corners(move.on)
            self.views.append((move, self._frame_up(corners, move.framing)))

    def key(self, frame: int, look_at: Vector) -> None:
        """Place the camera on a frame, focused on what the viewer should see."""
        view = self._view_at(frame)
        share = self.shot.creep * self.shot.elapsed.at(frame)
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

    def see_everything(self) -> None:
        """Let it see as far as there is anything. A sky may be thousands of units away."""
        solids = [thing for thing in self.scene.objects if thing.type in {"MESH", "CURVE"}]
        corners = (thing.matrix_world @ Vector(corner) for thing in solids for corner in thing.bound_box)
        farthest = max((corner.length for corner in corners), default=0)
        self.lens.clip_end = max(Technical.FARTHEST, Technical.ACROSS_EVERYTHING * farthest)

    def _view_at(self, frame: int) -> View:
        (_, view), *later = self.views
        for move, target in later:
            view = view.towards(target, move.progress.at(frame))
        if not self.shot.around:
            return view
        size, around = self.shot.size, self.shot.around.items()
        return view.moved(Around(**{name: track.at(frame) for name, track in around}), size.width / size.height)

    def _frame_up(self, corners: list[Vector], framing: Framing) -> View:
        """Move back until the subject fills its share of the picture area, then centre it there."""
        size, area = self.shot.size, self.shot.picture_area
        # Image-plane units: half the frame's height is the tangent of half the vertical angle.
        pixels_per_unit = size.height / 2 / (Technical.SENSOR_HEIGHT / 2 / framing.focal)
        wanted = Vector((area.left + area.width / 2 - size.width / 2, size.height / 2 - area.top - area.height / 2))
        wanted /= pixels_per_unit
        fit = Vector((area.width, area.height)) * framing.fill / pixels_per_unit

        away = framing.away
        turn = (-away).to_track_quat("-Z", "Y")
        centre = sum(corners, Vector()) / len(corners)
        place = centre + away * Technical.FIRST_DISTANCE
        for _ in range(Tuning.FITTING_STEPS):
            low, high = _extent(corners, place, turn)
            depth = -(turn.inverted() @ (centre - place)).z
            grow = max((high.x - low.x) / fit.x, (high.y - low.y) / fit.y)
            shift = ((low + high) / 2 - wanted) * depth
            place = place + turn @ Vector((shift.x, shift.y, 0)) + away * depth * (grow - 1)
        return View(place, turn, framing.focal, framing.fstop, centre)


def _extent(corners: list[Vector], place: Vector, turn: Quaternion) -> tuple[Vector, Vector]:
    """Find the lowest and highest points of a subject on the image plane."""
    seen = [turn.inverted() @ (corner - place) for corner in corners]
    across, up = [p.x / -p.z for p in seen], [p.y / -p.z for p in seen]
    return Vector((min(across), min(up))), Vector((max(across), max(up)))
