"""Fur, moss and grass: short fibres that grow from a surface."""

from dataclasses import dataclass

import bpy

from . import geometry as g
from .values import Tuning


@dataclass(frozen=True)
class Growth:
    """How a coat grows."""

    length: float
    count: int
    children: int  # grown around each of those
    thickness: float  # at the root
    taper: float  # of that, how much is left at the tip
    uneven: float  # of the length, how far each differs
    wander: float  # of the length, how far each is blown about
    rough: float  # how far each strays from its neighbours
    clump: float  # how tightly those grown around one lean to it
    seed: int


def grow(solid: g.Solid, material: bpy.types.Material, growth: Growth, where: str | None = None) -> None:
    """Grow a coat. `where` names a vertex group that says how densely, from 0 to 1.

    It lies by the first frame that a process renders, which is why every process starts on the same one.
    """
    solid.data.materials.append(material)
    solid.modifiers.new(f"Fibres {growth.seed}", "PARTICLE_SYSTEM")
    system = solid.particle_systems[-1]
    system.seed = growth.seed
    told = system.settings
    told.type, told.count, told.hair_length = "HAIR", growth.count, growth.length
    told.material = len(solid.data.materials)
    told.use_advanced_hair = True
    told.child_type, told.rendered_child_count = "INTERPOLATED", growth.children
    # The least that Blender has. A scene that is only measured needs no fur.
    told.child_percent = 1
    told.roughness_endpoint = told.roughness_2 = growth.rough
    told.clump_factor = growth.clump
    told.brownian_factor = growth.length * growth.wander
    told.factor_random = growth.length * growth.uneven
    told.root_radius, told.tip_radius, told.radius_scale = 1, growth.taper, growth.thickness
    told.hair_step = told.render_step = told.display_step = Tuning.FIBRE_STEPS
    if where:
        system.vertex_group_density = where
