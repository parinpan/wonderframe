"""Engines, quality and output. One place decides how a frame is rendered."""

from dataclasses import dataclass
from pathlib import Path

import bpy

from .look import Grade
from .shot import Shot
from .values import Technical, Tuning

GPU_KINDS = ("METAL", "OPTIX", "CUDA", "HIP")


@dataclass(frozen=True)
class Quality:
    """How much care a frame gets."""

    engine: str
    samples: int
    percent: int  # of full size


def empty_scene() -> bpy.types.Scene:
    """Start from nothing at all."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def new_scene(shot: Shot, percent: int = Technical.FULL_PERCENT) -> bpy.types.Scene:
    """Start from nothing, at the shot's size and speed."""
    scene = empty_scene()
    render = scene.render
    render.resolution_x, render.resolution_y = shot.size.width, shot.size.height
    render.resolution_percentage, render.fps = percent, shot.fps
    render.image_settings.file_format, render.image_settings.color_mode = "PNG", "RGB"
    return scene


def use_cycles(scene: bpy.types.Scene, samples: int) -> None:
    """Trace light, on the GPU where there is one."""
    scene.render.engine = "CYCLES"
    _choose_gpu(scene)
    cycles = scene.cycles
    cycles.samples = samples
    cycles.use_adaptive_sampling, cycles.adaptive_threshold = True, Tuning.NOISE_THRESHOLD
    cycles.use_denoising, cycles.denoiser, cycles.denoising_use_gpu = True, "OPENIMAGEDENOISE", True
    cycles.max_bounces, cycles.transparent_max_bounces = Tuning.BOUNCES, Tuning.TRANSPARENT_BOUNCES
    cycles.diffuse_bounces, cycles.glossy_bounces = Tuning.DIFFUSE_BOUNCES, Tuning.GLOSSY_BOUNCES
    cycles.sample_clamp_indirect = Tuning.BRIGHTEST_BOUNCE
    cycles.use_animated_seed = True
    scene.render.use_persistent_data = True


def use_workbench(scene: bpy.types.Scene) -> None:
    """Plain shapes, instantly: what a storyboard needs and nothing more."""
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light, shading.color_type = "STUDIO", "RANDOM"
    shading.show_cavity = shading.show_object_outline = shading.show_shadows = True
    scene.display.render_aa = Tuning.BOARD_SAMPLES
    scene.view_settings.view_transform, scene.view_settings.look = "Standard", "None"


def apply_grade(scene: bpy.types.Scene, grade: Grade) -> None:
    """Develop the picture the way the profile wants. Grain and vignette belong to the compositor."""
    scene.view_settings.view_transform, scene.view_settings.look = grade.view_transform, grade.contrast
    scene.render.use_motion_blur, scene.render.motion_blur_shutter = grade.shutter > 0, grade.shutter
    if grade.bloom_strength > 0:
        _add_bloom(scene, grade)


def render_still(scene: bpy.types.Scene, path: Path, frame: int) -> None:
    """Render one frame to a file."""
    scene.frame_set(frame)
    path.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def warm_up(scene: bpy.types.Scene, folder: Path) -> None:
    """Render a speck of frame 0 and throw it away.

    Fur takes its lie from the first frame a process renders. Starting every process on the same
    frame makes a shot come out the same whether it is rendered whole, in parts or resumed.
    """
    render, cycles = scene.render, scene.cycles
    percent, samples = render.resolution_percentage, cycles.samples
    render.resolution_percentage, cycles.samples = Tuning.SPECK_PERCENT, 1
    speck = folder / "partial-warm-up.png"
    render_still(scene, speck, 0)
    speck.unlink()
    render.resolution_percentage, cycles.samples = percent, samples


def _choose_gpu(scene: bpy.types.Scene) -> None:
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in GPU_KINDS:
        try:
            preferences.compute_device_type = kind
        except TypeError:  # this build of Blender does not know that kind
            continue
        preferences.get_devices()
        for device in preferences.devices:
            device.use = device.type != "CPU"
        scene.cycles.device = "GPU"
        return


def _add_bloom(scene: bpy.types.Scene, grade: Grade) -> None:
    """Glow only where light is truly bright."""
    tree = bpy.data.node_groups.new("Finish", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = tree
    layers, glare = tree.nodes.new("CompositorNodeRLayers"), tree.nodes.new("CompositorNodeGlare")
    settings = {
        "Type": "Bloom",
        "Threshold": grade.bloom_threshold,
        "Strength": grade.bloom_strength,
        "Size": grade.bloom_size,
    }
    for name, value in settings.items():
        glare.inputs[name].default_value = value
    output = tree.nodes.new("NodeGroupOutput")
    tree.links.new(layers.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"], output.inputs[0])
