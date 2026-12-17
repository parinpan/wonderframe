"""A small way to write shader graphs as expressions."""

import bpy


class Shader:
    """`s.node(type, Input=value_or_socket)` returns the node; index it for outputs."""

    def __init__(self, name, tree=None):
        self.material = None
        if tree is None:
            self.material = bpy.data.materials.new(name)
            self.material.use_nodes = True
            tree = self.material.node_tree
            tree.nodes.clear()
        self.tree = tree

    def node(self, kind, _props=None, **inputs):
        node = self.tree.nodes.new(kind)
        for key, value in (_props or {}).items():
            setattr(node, key, value)
        for key, value in inputs.items():
            self.feed(node, int(key[1:]) if key[0] == "_" else key.replace("_", " "), value)
        return node

    def feed(self, node, key, value):
        socket = node.inputs[key]
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif isinstance(value, tuple) and len(value) == 3 and socket.type == "RGBA":
            socket.default_value = (*value, 1.0)
        else:
            socket.default_value = value

    def math(self, operation, a, b=0.0, clamp=False):
        return self.node("ShaderNodeMath", {"operation": operation, "use_clamp": clamp}, _0=a, _1=b).outputs[0]

    def mix(self, factor, a, b):
        node = self.tree.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        sockets = [i for i in node.inputs if i.type == "RGBA"]
        self.feed(node, 0, factor)
        for socket, value in zip(sockets, (a, b)):
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, socket)
            else:
                socket.default_value = (*value, 1.0)
        return next(o for o in node.outputs if o.type == "RGBA")

    def ramp(self, factor, stops, interpolation="EASE"):
        node = self.node("ShaderNodeValToRGB", Fac=factor)
        ramp = node.color_ramp
        ramp.interpolation = interpolation
        while len(ramp.elements) < len(stops):
            ramp.elements.new(0.5)
        for element, (position, colour) in zip(ramp.elements, stops):
            element.position = position
            element.color = (*colour, 1.0) if isinstance(colour, tuple) else (colour, colour, colour, 1.0)
        return node.outputs["Color"]

    def noise(self, vector, scale, detail=4.0, roughness=0.5, distortion=0.0):
        return self.node("ShaderNodeTexNoise", Vector=vector, Scale=scale, Detail=detail, Roughness=roughness, Distortion=distortion).outputs[0]

    def coords(self, output="Object"):
        return self.node("ShaderNodeTexCoord").outputs[output]

    def bump(self, height, strength, distance, normal=None):
        node = self.node("ShaderNodeBump", Height=height, Strength=strength, Distance=distance)
        if normal is not None:
            self.feed(node, "Normal", normal)
        return node.outputs[0]

    def finish(self, surface, volume=None):
        output = self.tree.nodes.new("ShaderNodeOutputMaterial")
        self.tree.links.new(surface, output.inputs["Surface"])
        return self.material


def srgb(hex_colour):
    """Hex to linear RGB."""
    channels = [int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)
