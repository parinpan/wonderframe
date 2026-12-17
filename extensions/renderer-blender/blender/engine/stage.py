"""Plays any resolved shot. Nothing here knows about a particular video, subject or look."""

import importlib

import bpy
from mathutils import Vector

from .camera import Camera
from .cast import Cast
from .look import ProfileLook
from .motion import settle
from .shot import Glance, Shot


class Stage:
    """One shot, built and animated, ready to survey or render."""

    def __init__(self, scene: bpy.types.Scene, shot: Shot, look: str) -> None:
        self.scene, self.shot = scene, shot
        self.look: ProfileLook = importlib.import_module(look).Look(scene)
        self.cast = Cast(shot, self.look)
        self.camera = Camera(scene, shot, self.look.aperture_blades)
        self.cast.animate()
        self.camera.plan(self.cast, self.look.framings)
        self._light()
        self._direct_the_eye()

    def _light(self) -> None:
        self.scene.frame_set(0)
        subject = self.cast.bounds(self.shot.stage_for)
        self.look.light(self.cast.mood, subject.centre, subject.size)

    def _direct_the_eye(self) -> None:
        """Focus, the look's own guide and the slow creep all follow the same point."""
        guide = self.look.attention()
        points = [(glance, self._where(glance)) for glance in self.shot.attention]
        for frame in self.shot.keyed_frames:
            look_at = _gaze_at(points, frame)
            self.camera.key(frame, look_at, self.look.creep)
            guide.key(frame, look_at)

    def _where(self, glance: Glance) -> Vector:
        """Find a subject where it will be once the eye arrives."""
        self.scene.frame_set(min(glance.frame + glance.length, self.shot.last_frame))
        return self.cast.bounds(glance.on).centre


def _gaze_at(points: list[tuple[Glance, Vector]], frame: int) -> Vector:
    (_, gaze), *later = points
    for glance, point in later:
        gaze = gaze.lerp(point, settle(frame, glance.frame, glance.length))
    return gaze
