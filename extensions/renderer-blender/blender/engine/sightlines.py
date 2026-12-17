"""Finds what the camera can see by looking along straight lines from it."""

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

from .shot import Size
from .stage import Stage

type Edges = tuple[float, float, float, float]

GRID = 24  # sight lines across an anchor, each way


class SightLines:
    """The view from a stage's camera on the scene's current frame."""

    def __init__(self, stage: Stage) -> None:
        self.scene, self.cast = stage.scene, stage.cast
        self.size: Size = stage.shot.size

    def box(self, target: str) -> Edges | None:
        """Return pixels from the top left: left, top, right, bottom. None when any of it is behind the camera."""
        seen = [world_to_camera_view(self.scene, self.scene.camera, corner) for corner in self.cast.corners(target)]
        if any(point.z <= 0 for point in seen):
            return None
        across = [point.x * self.size.width for point in seen]
        down = [(1 - point.y) * self.size.height for point in seen]
        return min(across), min(down), max(across), max(down)

    def hidden_share(self, target: str) -> float:
        """Judge how much of an anchor something else covers, on a grid of sight lines through the picture."""
        area = self.box(target)
        if area is None:
            return 1.0
        graph = bpy.context.evaluated_depsgraph_get()
        eye = self.scene.camera.matrix_world.translation
        parts = [part.evaluated_get(graph) for part in self.cast.parts(target)]
        names = {part.name for part in parts}
        seen = covered = 0
        for ray in self._rays_through(area):
            is_hit, _, _, _, struck, _ = self.scene.ray_cast(graph, eye, ray.normalized())
            if is_hit and struck.name in names:
                seen += 1
            elif any(_would_hit(part, eye, ray) for part in parts):
                covered += 1
        return covered / (seen + covered) if seen + covered else 1.0

    def _rays_through(self, area: Edges) -> list[Vector]:
        left, top, right, bottom = area
        steps = [(step + 0.5) / GRID for step in range(GRID)]
        points = [(left + (right - left) * across, top + (bottom - top) * down) for down in steps for across in steps]
        return [self._ray(x, y) for x, y in points if 0 <= x < self.size.width and 0 <= y < self.size.height]

    def _ray(self, x: float, y: float) -> Vector:
        camera = self.scene.camera
        half_height = camera.data.sensor_height / 2 / camera.data.lens
        across = (x - self.size.width / 2) / (self.size.height / 2) * half_height
        up = (self.size.height / 2 - y) / (self.size.height / 2) * half_height
        return camera.matrix_world.to_quaternion() @ Vector((across, up, -1))


def _would_hit(part: bpy.types.Object, eye: Vector, ray: Vector) -> bool:
    """Whether a line would meet this part if nothing stood in the way."""
    inverse = part.matrix_world.inverted()
    is_hit, *_ = part.ray_cast(inverse @ eye, (inverse.to_3x3() @ ray).normalized())
    return is_hit
