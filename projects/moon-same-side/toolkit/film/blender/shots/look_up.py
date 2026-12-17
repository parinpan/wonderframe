"""The hook. 'Look up at the Moon tonight.' Two set-ups on the moor."""

import math

import bpy
from mathutils import Vector

from assets import pip as puppet
from assets import props, sets
from assets.performances import notice
from assets.pip import Move, alive, blend
from kit import light, render
from kit.motion import drift, settle, snap


def wonder(scene, fuzz=1.0, grass=0.5):
    """A: Pip's face, lamp-warm, with the Moon in both eyes."""
    sets.moor(grass=grass, village=False)
    rig = puppet.pip(fuzz=fuzz)
    rig.rotation_euler.z = math.radians(14)
    _, lamp = props.lantern((-0.50, -0.62, 0.02), 1.15, 11)
    sets.moon_in_sky((0.22, -0.80, 0.66), 60, 58, strength=9, detail=360)
    light.moon_and_lamp(scene, (1.3, -3.4, 3.9), warm_from=(-1.1, -1.9, 0.45), rim_from=(-1.6, 2.6, 1.9))
    camera = render.camera(scene, render.portrait(2.2), (0.36, -3.55, 0.64), (0.02, 0, 0.79), (0.03, -0.2, 0.69))
    return rig, camera, lamp


def vista(scene, fuzz=0.7, grass=1.0):
    """B: over Pip's shoulder, the whole Moon above the valley."""
    sets.moor(grass=grass)
    rig = puppet.pip(fuzz=fuzz)
    rig.location, rig.rotation_euler.z = (-0.14, 0, 0), math.radians(158)
    _, lamp = props.lantern((0.30, -0.22, 0.015), 1.15, 8)
    moon_direction = Vector((0.030, 1, 0.192))
    sets.moon_in_sky(moon_direction, 90, 11.4, strength=7.0, limb=34)
    light.moon_and_lamp(
        scene, (-2.6, -4.2, 2.9), (0, 0, 0.6), moon=85, moon_size=2.4,
        rim_from=(0.6, 8, 5.5), rim=1500, valley_from=(4, 4, 10), valley=4200, air=0.34,
    )
    camera = render.camera(scene, render.vista(4.0), (-0.18, -5.1, 0.74), (0.02, 0, 1.03), (0, 0, 0.6))
    return rig, camera, lamp


def _flicker(lamp, power, frames):
    for frame in range(-1, frames + 2):
        lamp.data.energy = power * (1 + 0.10 * drift(frame, 7, 2) + 0.05 * drift(frame, 3, 6))
        lamp.data.keyframe_insert("energy", frame=frame)


def act_wonder(scene, frames, cues):
    rig, camera, lamp = wonder(scene)
    _flicker(lamp, 11, frames)
    moonlight, moon = bpy.data.lights["MoonKey"], bpy.data.lights["MoonSun"]
    for frame in range(-1, frames + 2):
        puppet.apply(rig, notice(frame, cues["up"], cues["moon"]), frame)
        dawn = settle(frame, cues["up"] - 4, 26)
        for light_data, full in ((moonlight, 78), (moon, 9)):
            light_data.energy = full * (0.12 + 0.88 * dawn)
            light_data.keyframe_insert("energy", frame=frame)
        push = settle(frame, -20, frames + 40)
        render.aim(camera, (0.36 - 0.10 * push, -3.84 + 0.46 * push, 0.60 + 0.05 * push), (0.02, 0, 0.80 - 0.01 * push), (0.03, -0.2, 0.69), frame=frame)


def act_vista(scene, frames, cues):
    rig, camera, lamp = vista(scene)
    _flicker(lamp, 8, frames)
    cloud = sets.night_cloud(distance=72, height=13.2, width=62, depth=8.5)
    high = sets.night_cloud(distance=76, height=19.5, width=80, depth=6, density=0.4, seed=9)
    for frame in range(-1, frames + 2):
        for sheet, x, speed in ((cloud, 9.0, 0.185), (high, -8.0, 0.05)):
            sheet.location.x = x + speed * frame
            sheet.keyframe_insert("location", frame=frame)
        tilt = snap(frame, cues["face"], 14, 0.3)
        lean = settle(frame, 0, frames)
        gaze = {
            "head": Move(nod=17 + 3 * lean, tilt=-3 + 11 * tilt), "body": Move(nod=2 * lean, tilt=2.5 * tilt),
            "arm_L": Move(tilt=-5 - 5 * tilt), "arm_R": Move(tilt=6 + 4 * tilt),
        }
        puppet.apply(rig, blend(alive(frame, 1.2, 4), gaze), frame)
        rise = settle(frame, -24, frames + 48)
        render.aim(camera, (-0.10 - 0.16 * rise, -5.05 - 0.50 * rise, 0.76 + 0.08 * rise), (0.02, 0, 1.14 + 0.07 * rise), (0, 0, 0.6), frame=frame)


SHOTS = {"wonder": act_wonder, "vista": act_vista}
