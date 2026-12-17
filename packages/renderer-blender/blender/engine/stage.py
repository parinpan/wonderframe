"""Plays any resolved shot. Nothing here knows about a particular video, subject or look."""

import importlib
import math

import bpy
from mathutils import Quaternion, Vector

from . import contract
from .motion import EASES, clamp, settle


class Stage:
    """One shot, built and animated, ready to survey or render."""

    def __init__(self, scene, shot, profile):
        self.scene, self.shot = scene, shot
        self.look = importlib.import_module(profile).Look(scene)
        self.cast, self.contracts = {}, {}
        for alias, part in {"set": shot["set"], **shot["cast"]}.items():
            entry = contract.find(part["id"], part["module"])
            self.contracts[alias] = entry
            self.cast[alias] = entry.build(self.look, **part["options"])
        bpy.context.view_layer.update()
        self._lens()
        self._perform()
        self._shoot()

    @property
    def frames(self):
        return self.shot["durationInFrames"]

    def parts(self, target):
        alias, anchor = target.split(".")
        return self.cast[alias].anchors[anchor]

    def bounds(self, target):
        """World-space corners of every part an anchor owns."""
        graph = bpy.context.evaluated_depsgraph_get()
        corners = []
        for part in self.parts(target):
            solid = part.evaluated_get(graph)
            corners += [solid.matrix_world @ Vector(corner) for corner in solid.bound_box]
        return corners

    def centre(self, target):
        corners = self.bounds(target)
        low = Vector(map(min, zip(*corners)))
        high = Vector(map(max, zip(*corners)))
        return (low + high) / 2, (high - low).length / 2

    def pose(self, frame):
        """Every control at its value for this frame."""
        for alias, controls in self.shot["drivers"].items():
            self.cast[alias].pose(**{name.replace("-", "_"): value_at(track, frame) for name, track in controls.items()})

    def _perform(self):
        for frame in range(-1, self.frames + 2):
            self.pose(frame)
            for alias in self.shot["drivers"]:
                for part in self.cast[alias].moving:
                    for channel in ("location", "rotation_euler", "scale"):
                        part.keyframe_insert(channel, frame=frame)
                    keys = getattr(part.data, "shape_keys", None) if part.data else None
                    for block in keys.key_blocks[1:] if keys else ():
                        block.keyframe_insert("value", frame=frame)

    def _lens(self):
        data = bpy.data.cameras.new("Camera")
        self.camera = bpy.data.objects.new("Camera", data)
        self.scene.collection.objects.link(self.camera)
        self.scene.camera = self.camera
        self.camera.rotation_mode = "QUATERNION"
        data.sensor_fit, data.sensor_height, data.clip_end = "VERTICAL", 36, 500
        data.dof.use_dof, data.dof.aperture_blades = True, 9

    def _shoot(self):
        """Open on the subject as it stands. Later views leave room for all it will do while they last."""
        views, moves = [], self.shot["camera"]
        for k, move in enumerate(moves):
            arrival = min(move["frame"] + move["length"], self.frames - 1) if k else 0
            leaves = moves[k + 1]["frame"] if k + 1 < len(moves) else self.frames - 1
            corners = []
            for frame in range(arrival, leaves + 1, 5) if k else (0,):
                self.scene.frame_set(frame)
                corners += self.bounds(move["on"])
            views.append((move, self._frame_up(corners, move["framing"])))
        self.scene.frame_set(0)
        centre, size = self.centre(self.shot["stageFor"])
        self.look.light(self.cast["set"].mood, centre, size)
        lamp, offset, power = self.look.attention()
        attention = []
        for moment in self.shot["attention"]:
            self.scene.frame_set(min(moment["frame"] + moment["length"], self.frames - 1))
            attention.append((moment, self.centre(moment["on"])[0]))
        data = self.camera.data
        for frame in range(-1, self.frames + 2):
            view = views[0][1]
            for move, target in views[1:]:
                view = blend(view, target, settle(frame, move["frame"], move["length"]))
            look_at = attention[0][1]
            for moment, point in attention[1:]:
                look_at = look_at.lerp(point, settle(frame, moment["frame"], moment["length"]))
            place, turn, focal, fstop = view
            creep = self.look.creep * clamp((frame + 1) / (self.frames + 2))
            place = place.lerp(look_at, creep)
            self.camera.location, self.camera.rotation_quaternion = place, turn
            data.lens, data.dof.aperture_fstop = focal, fstop
            data.dof.focus_distance = -(turn.inverted() @ (look_at - place)).z
            self.camera.keyframe_insert("location", frame=frame)
            self.camera.keyframe_insert("rotation_quaternion", frame=frame)
            data.keyframe_insert("lens", frame=frame)
            data.dof.keyframe_insert("focus_distance", frame=frame)
            data.dof.keyframe_insert("aperture_fstop", frame=frame)
            lamp.location = look_at + offset
            lamp.rotation_euler = (-offset).to_track_quat("-Z", "Y").to_euler()
            lamp.data.energy = power * (1.0 if self.shot["attention"][0]["frame"] <= 0 else settle(frame, self.shot["attention"][0]["frame"], 12))
            lamp.keyframe_insert("location", frame=frame)
            lamp.keyframe_insert("rotation_euler", frame=frame)
            lamp.data.keyframe_insert("energy", frame=frame)

    def _frame_up(self, corners, framing):
        """Move back until the subject fills its share of the picture area, then centre it there."""
        rule = self.look.framings[framing]
        around, above = math.radians(rule["around"]), math.radians(rule["above"])
        away = Vector((math.sin(around) * math.cos(above), -math.cos(around) * math.cos(above), math.sin(above)))
        turn = (-away).to_track_quat("-Z", "Y")
        centre = sum(corners, Vector()) / len(corners)
        size, area = self.shot["size"], self.shot["pictureArea"]
        # Image-plane units: half the frame's height is tan(half the vertical angle).
        tall = 18 / rule["focal"]
        scale = size["height"] / 2 / tall
        wanted = Vector((area["left"] + area["width"] / 2 - size["width"] / 2, size["height"] / 2 - area["top"] - area["height"] / 2)) / scale
        fit = Vector((area["width"], area["height"])) * rule["fill"] / scale
        place = centre + away * 10
        for _ in range(24):
            seen = [turn.inverted() @ (corner - place) for corner in corners]
            flat = [Vector((p.x / -p.z, p.y / -p.z)) for p in seen]
            low = Vector((min(p.x for p in flat), min(p.y for p in flat)))
            high = Vector((max(p.x for p in flat), max(p.y for p in flat)))
            depth = -(turn.inverted() @ (centre - place)).z
            grow = max((high.x - low.x) / fit.x, (high.y - low.y) / fit.y)
            shift = ((low + high) / 2 - wanted) * depth
            place = place + turn @ Vector((shift.x, shift.y, 0)) + away * depth * (grow - 1)
        return place, turn, rule["focal"], rule["fstop"]


def value_at(track, frame):
    value = track["start"]
    for move in track["moves"]:
        progress = EASES[move["ease"]](frame, move["frame"], move["length"])
        value += (move["to"] - move["from"]) * progress
    return value


def blend(a, b, t):
    return a[0].lerp(b[0], t), Quaternion(a[1]).slerp(b[1], t), a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t
