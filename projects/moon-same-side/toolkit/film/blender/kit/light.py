"""Lighting rigs. Every frame has a reason for its light: a moon, a lamp, a sun."""

import bpy
from mathutils import Vector

from . import palette as c
from .geometry import link
from .resource import resource


def area(name, location, target, size, power, colour, parent=None):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.energy, data.color = "DISK", size, power, colour
    obj = link(bpy.data.objects.new(name, data), parent)
    obj.location = location
    obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    return obj


def sun(name, direction, strength, colour, angle=0.01):
    data = bpy.data.lights.new(name, "SUN")
    data.energy, data.color, data.angle = strength, colour, angle
    obj = link(bpy.data.objects.new(name, data))
    obj.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    return obj


def point(name, location, power, colour, radius=0.05, parent=None):
    data = bpy.data.lights.new(name, "POINT")
    data.energy, data.color, data.shadow_soft_size = power, colour, radius
    obj = link(bpy.data.objects.new(name, data), parent)
    obj.location = location
    return obj


def ambient(scene, colour, strength):
    """Light from the air itself, hidden from the camera."""
    world = bpy.data.worlds.new("Air")
    scene.world = world
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs[0].default_value, background.inputs[1].default_value = (*colour, 1), strength


@resource("lighting.moon-and-lamp", "lighting", "1.0.0", "Night exterior: cool moonlight on one side, human lamplight on the other, a cold rim and a lit valley.", ["night", "exterior", "character", "moon"])
def moon_and_lamp(scene, moon_from, subject=(0, 0, 0.7), moon=78.0, moon_size=1.6, warm_from=None, warm=22.0, rim_from=None, rim=170.0, valley_from=(-6, -2, 12), valley=3200.0, air=0.25):
    """Pass `warm_from` when a lamp models a face, `rim_from` when a dark shape meets a dark sky.
    Returns the moonlight, which can be keyed as clouds part."""
    ambient(scene, c.INDIGO, air)
    key = area("MoonKey", moon_from, subject, moon_size, moon, (0.76, 0.85, 1.0))
    key.visible_glossy = False
    if warm_from:
        area("LampWarmth", warm_from, subject, 0.7, warm, c.LAMP).visible_glossy = False
    if rim_from:
        area("Rim", rim_from, subject, 1.6, rim, (0.46, 0.58, 1.0))
    area("Valley", valley_from, (-1, 20, -1), 5.5, valley, (0.52, 0.62, 1.0))
    return key


@resource("lighting.workshop-night", "lighting", "1.0.0", "Interior: amber key raking a model, blue window from the far side, a soft glow on the watcher's face.", ["interior", "night", "warm", "explain"])
def workshop_night(scene, subject=(0, 0, 0.5), watcher=(-0.8, 1.35, 0.6), key=330.0, window=330.0, face=80.0, air=0.10):
    ambient(scene, c.INDIGO, air)
    x, y, z = subject
    area("Key", (x - 3.0, y - 2.4, z + 3.7), subject, 0.9, key, (1.0, 0.80, 0.58))
    area("Window", (x + 4.2, y + 1.2, z + 2.9), subject, 1.6, window, (0.45, 0.60, 1.0))
    area("WatcherGlow", (-1.2, -0.6, 2.4), watcher, 0.7, face, (1.0, 0.82, 0.62))


@resource("lighting.workbench", "lighting", "1.0.0", "Model on a bench at night: warm raking key, cool rim, deep falloff behind.", ["interior", "model", "explain"])
def workbench(scene, subject, scale=1.0, key=420.0, rim=520.0, air=0.05):
    ambient(scene, c.INDIGO, air)
    x, y, z = subject
    area("Key", (x - 3.2 * scale, y - 3.0 * scale, z + 3.6 * scale), subject, 1.4 * scale, key * scale**2, (1.0, 0.82, 0.62))
    area("Rim", (x + 3.4 * scale, y + 3.6 * scale, z + 2.2 * scale), subject, 2.2 * scale, rim * scale**2, (0.42, 0.58, 1.0))
    area("Bounce", (x + 2.0 * scale, y - 4.0 * scale, z - 0.6 * scale), subject, 4.0 * scale, 40 * scale**2, (0.9, 0.55, 0.45))


@resource("lighting.deep-space", "lighting", "1.0.0", "One hard sun, the faintest cool fill: space stays dark and bodies stay round.", ["space", "planet"])
def deep_space(scene, sun_direction, strength=4.0, fill=0.035):
    ambient(scene, c.INDIGO, fill)
    return sun("Sun", sun_direction, strength, (1.0, 0.93, 0.82), 0.02)
