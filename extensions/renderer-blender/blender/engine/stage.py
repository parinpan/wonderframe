"""Plays any resolved shot. Nothing here knows about a particular video, subject or look."""

from typing import Any

import bpy
from mathutils import Vector

from .camera import Camera
from .cast import Cast
from .look import Look
from .resources import read
from .shot import Glance, Shot, Track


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
        self.camera.see_everything()

    def _light(self) -> None:
        self.scene.frame_set(0)
        subject = self.cast.bounds(self.shot.light_for)
        lamps = self.look.light(subject.centre, subject.size)
        for name, track in self.shot.lamps.items():
            if name not in lamps:
                raise KeyError(f"this light has no lamp {name}; it has {', '.join(lamps) or 'none'}")
            _key_lamp(lamps[name].data, track, self.shot.keyed_frames)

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


def _key_lamp(lamp: bpy.types.Light, track: Track, frames: range) -> None:
    """Play its strength, as a share of what the look gave it."""
    usual = lamp.energy
    for frame in frames:
        lamp.energy = usual * track.at(frame)
        lamp.keyframe_insert("energy", frame=frame)


def _gaze_at(points: list[tuple[Glance, Vector]], frame: int) -> Vector:
    (_, gaze), *later = points
    for glance, point in later:
        gaze = gaze.lerp(point, glance.progress.at(frame))
    return gaze
