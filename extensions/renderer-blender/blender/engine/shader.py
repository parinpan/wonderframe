"""A small way to write shader graphs as expressions."""

from collections.abc import Callable, Hashable, Sequence
from functools import reduce
from typing import Any

import bpy

from .values import Technical

type Colour = tuple[float, float, float]
type Socket = bpy.types.NodeSocket


class Shader:
    """One material, written node by node.

    `shader.node(type, Base_Color=value_or_socket)` makes a node and feeds its inputs. Underscores
    stand for spaces, and `_0`, `_1` name inputs by position where Blender gives several one name.
    """

    def __init__(self, name: str) -> None:
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.tree.nodes.clear()
        self._made: dict[Hashable, Any] = {}

    def once[Part](self, name: Hashable, make: Callable[[], Part]) -> Part:
        """Make a part of the graph the first time it is asked for."""
        if name not in self._made:
            self._made[name] = make()
        return self._made[name]

    def image(self, name: str) -> bpy.types.Image:
        """Find an image that a resource opened or drew."""
        return bpy.data.images[name]

    def node(self, kind: str, settings: dict[str, Any] | None = None, **inputs: Any) -> bpy.types.Node:  # noqa: ANN401
        """Make a node, set its properties and feed its inputs."""
        node = self.tree.nodes.new(kind)
        for name, value in (settings or {}).items():
            setattr(node, name, value)
        for name, value in inputs.items():
            key = int(name[1:]) if name.startswith("_") else name.replace("_", " ")
            self._feed(node.inputs[key], value)
        return node

    def math(self, operation: str, a: float | Socket, b: float | Socket = 0.0, *, clamp: bool = False) -> Socket:
        """Combine two numbers."""
        return self.node("ShaderNodeMath", {"operation": operation, "use_clamp": clamp}, _0=a, _1=b).outputs[0]

    def mix(self, share: float | Socket, a: Colour | Socket, b: Colour | Socket) -> Socket:
        """Blend two colours."""
        node = self.tree.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        self._feed(node.inputs[0], share)
        first, second = (socket for socket in node.inputs if socket.type == "RGBA")
        self._feed(first, a)
        self._feed(second, b)
        return next(socket for socket in node.outputs if socket.type == "RGBA")

    def largest(self, values: Sequence[Socket]) -> Socket:
        """Take the largest of some numbers."""
        return reduce(lambda one, other: self.math("MAXIMUM", one, other), values)

    def ramp(self, share: Socket, stops: Sequence[tuple[float, Colour]]) -> Socket:
        """Run through colours, easing at each, by how far along a number is."""
        node = self.node("ShaderNodeValToRGB", Fac=share)
        scale = node.color_ramp
        scale.interpolation = "EASE"
        while len(scale.elements) < len(stops):
            scale.elements.new(1)
        for element, (place, colour) in zip(scale.elements, stops, strict=True):
            element.position, element.color = place, (*colour, 1.0)
        return node.outputs["Color"]

    def noise(self, vector: Socket, scale: float, detail: float, roughness: float, distortion: float = 0.0) -> Socket:
        """Vary smoothly and at random."""
        inputs = {"Vector": vector, "Scale": scale, "Detail": detail, "Roughness": roughness, "Distortion": distortion}
        return self.node("ShaderNodeTexNoise", **inputs).outputs[0]

    def position(self) -> Socket:
        """Where a point is on its own object, so patterns travel with it."""
        return self.node("ShaderNodeTexCoord").outputs["Object"]

    def spread(self) -> Socket:
        """Where a point is on its own object before it bends, from 0 to 1 each way, so patterns travel with cloth."""
        return self.node("ShaderNodeTexCoord").outputs["Generated"]

    def bump(self, height: Socket, strength: float, distance: float, over: Socket | None = None) -> Socket:
        """Suggest relief without adding geometry, over other relief if there is any."""
        under = {} if over is None else {"Normal": over}
        return self.node("ShaderNodeBump", Height=height, Strength=strength, Distance=distance, **under).outputs[0]

    def finish(self, surface: Socket) -> bpy.types.Material:
        """Connect the surface and hand over the material."""
        output = self.tree.nodes.new("ShaderNodeOutputMaterial")
        self.tree.links.new(surface, output.inputs["Surface"])
        return self.material

    def _feed(self, socket: Socket, value: Any) -> None:  # noqa: ANN401
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif isinstance(value, tuple) and socket.type == "RGBA":
            socket.default_value = (*value, 1.0)
        else:
            socket.default_value = value


def srgb(hex_colour: str) -> Colour:
    """Turn `#rrggbb` into linear light."""
    red, green, blue = (channel / Technical.BRIGHTEST_BYTE for channel in bytes.fromhex(hex_colour[1:]))
    return _linear(red), _linear(green), _linear(blue)


def _linear(channel: float) -> float:
    if channel <= Technical.SRGB_LINEAR_BELOW:
        return channel / Technical.SRGB_SLOPE
    return ((channel + Technical.SRGB_OFFSET) / (1 + Technical.SRGB_OFFSET)) ** Technical.SRGB_POWER
