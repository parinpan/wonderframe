"""Reads a glTF model as a resource. Nodes are its parts and marks, materials its surfaces, and clips its controls."""

import json
import re
import struct
from pathlib import Path
from typing import Any

import bpy

from .look import Wardrobe
from .values import Technical

GLB_START = struct.Struct("<4sIIII")  # its name, version and length, then the length and kind of the first chunk
COPY_NUMBER = re.compile(r"\.\d\d\d+$")  # what Blender adds to a name that is taken

type Said = dict[str, Any]
type Channel = tuple[bpy.types.Object, str, int, bpy.types.FCurve]


class Model:
    """A control's number is how many seconds into the clip of that name to be. Nothing else about a clip matters."""

    def __init__(self, file: Path, look: Wardrobe, parts: frozenset[str], marks: frozenset[str]) -> None:
        said = _read(file)
        _refuse_links(file, said)
        _refuse_namesakes(file, said, parts | marks)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(file), loglevel=Technical.ONLY_ERRORS)
        nodes = [thing for thing in bpy.data.objects if thing not in before]
        named = {COPY_NUMBER.sub("", node.name): node for node in nodes}
        # A model may have more names than its definition. Those are nobody's business.
        solids = {name: _solids_in(named[name]) for name in parts & named.keys()}
        self.parts = {name: found for name, found in solids.items() if found}
        self.marks = {name: named[name] for name in marks & named.keys()}
        self.clips = _clips_of(nodes)
        self._by_argument = {name.replace("-", "_"): clip for name, clip in self.clips.items()}
        self.moving = [node for node in nodes if node.animation_data]
        for node in nodes:
            node.animation_data_clear()
        # Several nodes may share one mesh, which is dressed once, or its new materials would be taken for old ones.
        for mesh in dict.fromkeys(node.data for node in nodes if node.type == "MESH"):
            _dress(mesh, look)
        # Importing leaves everything wherever its clip has it on the scene's present frame.
        self.pose(**dict.fromkeys(self._by_argument, 0.0))

    def pose(self, **controls: float) -> None:
        """Set every control at once."""
        frames_a_second = bpy.context.scene.render.fps
        for name, seconds in controls.items():
            for thing, path, index, curve in self._by_argument[name]:
                getattr(thing, path)[index] = curve.evaluate(seconds * frames_a_second)


def _read(file: Path) -> Said:
    """Read what a binary model says of itself."""
    data = file.read_bytes()
    kind, _, _, length, _ = GLB_START.unpack_from(data)
    if kind != b"glTF":
        raise ValueError(f"{file.name} is not a binary glTF model (.glb)")
    return json.loads(data[GLB_START.size : GLB_START.size + length])


def _refuse_links(file: Path, said: Said) -> None:
    """Refuse a model that keeps anything in other files, because nobody declared those."""
    if any("uri" in each for each in (*said.get("buffers", ()), *said.get("images", ()))):
        raise ValueError(f"{file.name} keeps part of itself in other files; save it as one")


def _refuse_namesakes(file: Path, said: Said, promised: frozenset[str]) -> None:
    """Refuse two things that go by one promised name. Blender would number the second, and nobody could tell which."""
    nodes = [COPY_NUMBER.sub("", node.get("name", "")) for node in said.get("nodes", ())]
    clips = [clip.get("name", "") for clip in said.get("animations", ())]
    twice = sorted(name for name in promised if nodes.count(name) > 1) + sorted(_repeated(clips))
    if twice:
        raise ValueError(f"{file.name} has more than one thing called {', '.join(twice)}; give each a name of its own")


def _repeated(names: list[str]) -> set[str]:
    return {name for name in names if names.count(name) > 1}


def _solids_in(node: bpy.types.Object) -> list[bpy.types.Object]:
    return [each for each in (node, *node.children_recursive) if each.type == "MESH"]


def _clips_of(nodes: list[bpy.types.Object]) -> dict[str, list[Channel]]:
    """Every clip, and what it moves. Two that move the same thing could not be told apart."""
    clips: dict[str, list[Channel]] = {}
    moved_by: dict[tuple[bpy.types.Object, str, int], str] = {}
    for node in nodes:
        for track in node.animation_data.nla_tracks if node.animation_data else ():
            for curve in _curves_in(track):
                channel = (node, curve.data_path, curve.array_index)
                if moved_by.setdefault(channel, track.name) != track.name:
                    raise ValueError(f"{moved_by[channel]} and {track.name} both move {node.name}")
                # Movements overshoot on purpose, so a clip goes on past its ends as it was going.
                curve.extrapolation = "LINEAR"
                clips.setdefault(track.name, []).append((*channel, curve))
    return clips


def _curves_in(track: bpy.types.NlaTrack) -> list[bpy.types.FCurve]:
    return [
        curve
        for strip in track.strips
        for layer in strip.action.layers
        for part in layer.strips
        for curve in part.channelbag(strip.action_slot).fcurves
    ]


def _dress(mesh: bpy.types.Mesh, look: Wardrobe) -> None:
    """Give every surface what this look makes it of. What the model's author painted is only a name here."""
    if not mesh.materials or None in mesh.materials[:]:
        raise ValueError(f"{mesh.name} has a surface without a name; give it a material called what it is for")
    for slot, material in enumerate(mesh.materials[:]):
        mesh.materials[slot] = look.surface(COPY_NUMBER.sub("", material.name))
