"""Engines, quality and output. One place decides how a frame is rendered."""

import os

import bpy


def new_scene(size, fps, percent=100):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    render = scene.render
    render.resolution_x, render.resolution_y, render.fps = size["width"], size["height"], fps
    render.resolution_percentage = percent
    render.image_settings.file_format, render.image_settings.color_mode = "PNG", "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    return scene


def cycles(scene, samples, motion_blur=True):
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


def workbench(scene):
    """Plain shapes, instantly: what a storyboard needs and nothing more."""
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light, shading.color_type = "STUDIO", "RANDOM"
    shading.show_cavity, shading.show_object_outline, shading.show_shadows = True, True, True
    scene.display.render_aa = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"


def bloom(scene, strength):
    """Only where light is truly bright. Grain and vignette belong to the compositor."""
    tree = bpy.data.node_groups.new("Finish", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = tree
    layers, glare = tree.nodes.new("CompositorNodeRLayers"), tree.nodes.new("CompositorNodeGlare")
    for key, value in {"Type": "Bloom", "Threshold": 1.0, "Strength": strength, "Size": 0.55}.items():
        if key in glare.inputs:
            glare.inputs[key].default_value = value
    output = tree.nodes.new("NodeGroupOutput")
    tree.links.new(layers.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"], output.inputs[0])


def warm_up(scene, folder):
    """Fur takes its lie from the first frame a process renders. Rendering a speck of frame 0
    first makes every frame the same whether a shot is rendered whole, in parts or resumed."""
    render, c = scene.render, scene.cycles
    kept = render.resolution_percentage, c.samples
    render.resolution_percentage, c.samples = 2, 1
    path = os.path.join(folder, "warm-up.png")
    still(scene, path, 0)
    os.remove(path)
    render.resolution_percentage, c.samples = kept


def still(scene, path, frame):
    scene.frame_set(frame)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
