"""Cameras, engines and output. One place decides how a frame is finished."""

import math
import os

import bpy
from mathutils import Vector

from .resource import resource

WIDTH, HEIGHT, FPS = 1080, 1920, 30


def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    render = scene.render
    render.resolution_x, render.resolution_y, render.fps = WIDTH, HEIGHT, FPS
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    return scene


def cycles(scene, samples=96, motion_blur=True):
    """Path tracing on the GPU: true soft light, bounced colour and fine fibre."""
    scene.render.engine = "CYCLES"
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.get_devices()
        for device in preferences.devices:
            device.use = device.type != "CPU"
        scene.cycles.device = "GPU"
        break
    c = scene.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, 0.02
    c.use_denoising, c.denoiser, c.denoising_use_gpu = True, "OPENIMAGEDENOISE", True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 6, 3, 3, 24
    c.sample_clamp_indirect = 6.0
    c.use_animated_seed = True
    scene.render.use_persistent_data = True
    scene.render.use_motion_blur, scene.render.motion_blur_shutter = motion_blur, 0.45


def eevee(scene, samples=64):
    """Rasterised, for blocking and fast previews."""
    scene.render.engine = "BLENDER_EEVEE"
    e = scene.eevee
    e.taa_render_samples, e.use_raytracing, e.use_shadows = samples, True, True


@resource("lens.portrait", "lens", "1.0.0", "85 mm, shallow focus: characters and small wonders.", ["close", "character"])
def portrait(fstop=2.0):
    return {"focal": 85, "fstop": fstop}


@resource("lens.vista", "lens", "1.0.0", "50 mm, gentle falloff: a subject held inside its world.", ["wide", "establishing"])
def vista(fstop=4.0):
    return {"focal": 50, "fstop": fstop}


@resource("lens.bench", "lens", "1.0.0", "70 mm at table height: makes models feel like precious objects.", ["model", "explain"])
def bench(fstop=5.6):
    return {"focal": 70, "fstop": fstop}


def camera(scene, preset, location, target, focus=None):
    data = bpy.data.cameras.new("Camera")
    obj = bpy.data.objects.new("Camera", data)
    scene.collection.objects.link(obj)
    scene.camera = obj
    data.sensor_fit, data.sensor_height = "VERTICAL", 36
    data.lens, data.clip_end = preset["focal"], 5000
    data.dof.use_dof, data.dof.aperture_fstop, data.dof.aperture_blades = True, preset["fstop"], 9
    aim(obj, location, target, focus)
    return obj


def aim(obj, location, target, focus=None, roll=0.0, frame=None):
    """Point the camera. With `frame`, also key it."""
    location, target = Vector(location), Vector(target)
    obj.location = location
    rotation = (target - location).to_track_quat("-Z", "Y")
    obj.rotation_mode = "QUATERNION"
    from mathutils import Quaternion

    obj.rotation_quaternion = rotation @ Quaternion((0, 0, 1), math.radians(roll))
    obj.data.dof.focus_distance = (Vector(focus if focus is not None else target) - location).length
    if frame is not None:
        for channel in ("location", "rotation_quaternion"):
            obj.keyframe_insert(channel, frame=frame)
        obj.data.dof.keyframe_insert("focus_distance", frame=frame)


def finish_grade(scene, bloom=0.35):
    """Bloom only where light is truly bright. Grain and vignette belong to Remotion."""
    tree = bpy.data.node_groups.new("Finish", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = tree
    layers = tree.nodes.new("CompositorNodeRLayers")
    glare = tree.nodes.new("CompositorNodeGlare")
    for key, value in {"Type": "Bloom", "Threshold": 1.0, "Strength": bloom, "Size": 0.55}.items():
        if key in glare.inputs:
            glare.inputs[key].default_value = value
    output = tree.nodes.new("NodeGroupOutput")
    tree.links.new(layers.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"], output.inputs[0])


def still(scene, path, frame=None):
    if frame is not None:
        scene.frame_set(frame)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
