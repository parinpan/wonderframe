"""The explanation: a machine you can believe, then the real distance."""

import math

from assets import bodies, instruments, props, sets
from assets import pip as puppet
from assets.performances import follow
from assets.pip import Move, blend, scaled
from kit import light, render
from kit.motion import blink, cruise, settle, snap


def bench(scene, fuzz=0.7):
    """C: the orrery turning on the bench while Pip watches from the far side."""
    sets.workshop(shelf_height=-1.0)
    machine = instruments.orrery()
    machine.pose(orbit=-38, moon_turn=-38, earth_turn=-75)
    rig = puppet.pip(fuzz=fuzz)
    rig.location, rig.scale = (-0.84, 1.34, -0.16), (1.20,) * 3
    rig.rotation_euler.z = math.radians(12)
    light.workshop_night(scene)
    camera = render.camera(scene, render.bench(2.4), (0.4, -5.8, 5.3), (-0.02, 0.44, 0.50), (0.1, -0.35, 0.7))
    return rig, camera, machine


def far_side(scene):
    """D: behind the Moon, looking home. Sizes and distance are both true."""
    sets.deep_sky()
    moon = bodies.moon(detail=2880, relief=3.0)
    earth = bodies.earth(drift=0.4)
    # The Moon's near side (+X) looks along +Y, to an Earth 384,400 km away.
    earth.location = (0, 384.4, 0)
    moon.rotation_euler.z = math.radians(90)
    earth.rotation_euler = (0, math.radians(14), math.radians(-120))
    light.deep_space(scene, (0.74, 0.60, -0.30), 4.6, 0.10)
    camera = render.camera(scene, render.bench(22), (1.7, -13.6, 2.3), (0.56, 0, 0.62), (0, -1.5, 0))
    camera.data.dof.use_dof = False
    camera.data.clip_end = 12000
    return None, camera, moon


def act_bench(scene, frames, cues):
    """The arm makes exactly one orbit, from 'turns' to the end of 'orbit'."""
    rig, camera, machine = bench(scene)
    start = cues["turns"] - 12
    length = cues["about"] + 14 - start
    home = -38.0
    facing = rig.rotation_euler.z

    def orbit(frame):
        creep = 0.05 * (frame - start)
        return home + creep * (1 - settle(frame, start, 30)) + 360 * cruise(frame, start, length)

    def bearing(frame):
        """Where the little Moon is, as a turn of Pip's head."""
        a = math.radians(orbit(frame))
        dx, dy = instruments.ARM * math.cos(a) - rig.location.x, instruments.ARM * math.sin(a) - rig.location.y
        return max(-48.0, min(48.0, math.degrees(math.atan2(dx, -dy) - facing)))

    for frame in range(-1, frames + 2):
        angle = orbit(frame)
        machine.pose(angle, angle, -75 + frame * 0.35)
        for part in (machine.arm, machine.moon, machine.earth, machine.gear):
            part.keyframe_insert("rotation_euler", frame=frame)
        pleased = snap(frame, cues["days"], 10, 0.4)
        shut = blink(frame, 22, start + 34, cues["about"] + 4, cues["days"] + 2, frames - 14)
        lids = Move(nod=-0.16 + shut * 1.05 + 0.14 * pleased)
        delight = {"head": Move(nod=6, tilt=8), "brow_L": Move(shift=(0, 0, 0.008)), "brow_R": Move(shift=(0, 0, 0.008)), "smile": Move(scale=(1.35, 1, 1.35))}
        watching = follow(frame, bearing, lambda _: 9.0)
        puppet.apply(rig, blend(watching, scaled(delight, pleased), {"lid_L": lids, "lid_R": lids}), frame)
        arc = settle(frame, -30, frames + 60)
        a = math.radians(-87 + 8 * arc)
        reach = 5.95 - 0.35 * arc
        render.aim(camera, (reach * math.cos(a), reach * math.sin(a), 5.45 - 0.3 * arc), (-0.02, 0.44, 0.50), (0.0, -0.1, 0.75), frame=frame)


def act_far_side(scene, frames, cues):
    """A slow drift that lets Earth clear the Moon's edge."""
    _, camera, _ = far_side(scene)
    for frame in range(-1, frames + 2):
        t = settle(frame, -30, frames + 60)
        render.aim(camera, (1.45 + 0.5 * t, -13.6, 2.3), (0.50 + 0.12 * t, 0, 0.62), (0, -1.5, 0), frame=frame)


SHOTS = {"bench": act_bench, "far_side": act_far_side}
