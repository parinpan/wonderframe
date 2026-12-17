"""Plays any resolved shot. Nothing here knows about a particular video, subject or look."""

from typing import Any

import bpy
from mathutils import Vector

from .camera import Camera
from .cast import Cast
from .look import Look
from .resources import read
from .shot import Glance, Shot


class Stage:
    """One shot, built and animated, ready to survey or render."""

    def __init__(self, scene: bpy.types.Scene, shot: Shot, job: dict[str, Any]) -> None:
        self.scene, self.shot = scene, shot
        self.look = Look(scene, job["look"])
        self.cast = Cast(shot, self.look, read(job))
        self.camera = Camera(scene, shot, self.look.aperture_blades)
        self.cast.animate()
        self.camera.plan(self.cast)
        self._light()
        self._direct_the_eye()

    def _light(self) -> None:
        self.scene.frame_set(0)
        subject = self.cast.bounds(self.shot.light_for)
        self.look.light(subject.centre, subject.size)

    def _direct_the_eye(self) -> None:
        """Focus, whatever draws the eye and the slow creep all follow the same point."""
        guide = self.look.guide()
        points = [(glance, self._where(glance)) for glance in self.shot.attention]
        for frame in self.shot.keyed_frames:
            look_at = _gaze_at(points, frame)
            self.camera.key(frame, look_at)
            if guide:
                guide.key(frame, look_at)

    def _where(self, glance: Glance) -> Vector:
        """Find a subject where it will be once the eye arrives."""
        self.scene.frame_set(min(glance.frame + glance.length, self.shot.last_frame))
        return self.cast.bounds(glance.on).centre


def _gaze_at(points: list[tuple[Glance, Vector]], frame: int) -> Vector:
    (_, gaze), *later = points
    for glance, point in later:
        gaze = gaze.lerp(point, glance.progress.at(frame))
    return gaze
