"""Whether a resource gets only what it promised, light falls only where it is aimed, and a saved scene is whole."""

import math
import sys
import tempfile
from pathlib import Path
from types import ModuleType

import bpy
from mathutils import Vector

from engine import geometry as g
from engine import globe
from engine.camera import Camera
from engine.cast import Cast, _aim
from engine.fields import Kept
from engine.plates import _pack
from engine.resources import Product, Resource
from engine.shot import Track
from engine.stage import Stage
from engine.values import Technical
from trial import glow, look, near, refused, stand_in, wardrobe


def check_a_lamp_that_nobody_promised_is_refused() -> None:
    worn = wardrobe({}, ["candle"])
    assert worn.lamp("candle", (0, 0, 0), power=1, radius=1)
    assert worn.lit == {"candle"}
    refused(lambda: worn.lamp("torch", (0, 0, 0), power=1, radius=1), "a lamp for torch")
    refused(lambda: worn.sun("torch", (0, 0, -1), 1, 1, only=g.empty("Place")), "a lamp for torch")


def _resource(code: str, **told: object) -> Resource:
    module = ModuleType("trial_resource")
    exec(code, vars(module))
    sys.modules["trial_resource"] = module
    names = {kind: told.get(kind, ()) for kind in ("parts", "marks", "controls", "lamps")}
    surfaces = told.get("surfaces", {})
    return Resource.from_job("any/thing", {"file": "", "module": "trial_resource", "surfaces": surfaces, **names})


def _build(resource: Resource, options: dict[str, str] | None = None) -> Product:
    return resource.build(look(lamps=["candle"]), options or {}, {})


LANTERN = """
class Lantern:
    parts = {}

def build(look, lit="yes"):
    if lit == "yes":
        look.lamp("candle", (0, 0, 0), 1, 1)
    return Lantern()
"""


def check_a_lamp_that_never_comes_is_missed() -> None:
    assert _build(_resource(LANTERN, lamps=["candle"])).lamps == {"candle"}
    dark = "class Dark: parts = {}\nbuild = lambda look: Dark()"
    refused(lambda: _build(_resource(dark, lamps=["candle"])), "lamps: missing")
    # With options, only whoever builds every choice can tell.
    assert not _build(_resource(LANTERN, lamps=["candle"]), {"lit": "no"}).lamps
    refused(lambda: _build(_resource(LANTERN), {"lit": "yes"}), "a lamp for candle")


def check_a_place_is_seen_from_where_a_member_was_put() -> None:
    holder = g.empty("Holder", (1, 2, 3))
    holder.rotation_euler.z, holder.scale = math.radians(90), (2, 2, 2)
    bpy.context.view_layer.update()
    cast = stand_in(holders={"ann": holder}, bounds=lambda _: stand_in(centre=Vector((1, 4, 3))))
    near((Cast.place(cast, "ball.whole", "ann") - Vector((1, 0, 0))).length, 0, 1e-5)
    for nobody in (None, "somebody"):
        near((Cast.place(cast, "ball.whole", nobody) - Vector((1, 4, 3))).length, 0, 1e-6)


def check_a_surface_gives_just_what_it_promised() -> None:
    worn = wardrobe({"rock": frozenset({"height"}), "sand": frozenset()})
    height = {"height": Kept("height")}
    assert list(worn.surface("rock", gives=height)["gives"]) == ["height"]
    refused(lambda: worn.surface("rock"), "gives height, and it gives nothing")
    refused(lambda: worn.surface("sand", gives=height), "gives nothing, and it gives height")
    refused(lambda: worn.surface("mud"), "a surface for mud")


def check_two_that_are_given_something_else_do_not_share_a_material() -> None:
    worn = wardrobe({"rock": frozenset({"height"})})
    one, same, other = (worn.surface("rock", gives={"height": Kept(name)}) for name in ("low", "low", "high"))
    assert one == same
    assert one != other


def check_a_sun_shines_the_way_it_is_told_and_only_on_its_own() -> None:
    chosen = look(lamps=["sun"])
    worn = chosen.worn({}, {}, frozenset({"sun"}))
    place, elsewhere = g.empty("Place"), g.rounded_box("Other", (2, 2, 2), (3, 3, 3), 0.01, glow(0))
    inside = g.empty("Inside", parent=place)
    ball = globe.Globe(24).solid("Ball", 1, glow(0), inside)
    sun = worn.sun("sun", (0, 1, 0), 5, 0.1, only=place)
    for aimed in chosen.aimed:
        _aim(*aimed)
    bpy.context.view_layer.update()
    near((sun.matrix_world.to_3x3() @ Vector((0, 0, -1)) - Vector((0, 1, 0))).length, 0, 1e-5)
    near(sun.data.energy, 5, 1e-6)
    linking = sun.light_linking
    for reached in (linking.receiver_collection, linking.blocker_collection):
        assert list(reached.objects) == [ball]
        assert elsewhere not in list(reached.objects)


def check_a_lamp_is_played_as_a_share_of_its_usual_strength() -> None:
    data = bpy.data.lights.new("Lamp", "POINT")
    thing = g.link(bpy.data.objects.new("Lamp", data))
    data.energy = 40
    subject = stand_in(centre=Vector(), size=1)

    def light(track: str) -> None:
        shot = stand_in(light_for="any", lamps={track: Track(-1, (0.0, 0.25, 0.5, 1.0))}, keyed_frames=range(-1, 3))
        cast, worn = stand_in(bounds=lambda _: subject), stand_in(light=lambda *_: {"window": thing})
        Stage._light(stand_in(scene=bpy.context.scene, shot=shot, cast=cast, look=worn))

    refused(lambda: light("door"), "no lamp door; it has window")
    light("window")
    for frame, power in ((-1, 0), (0, 10), (1, 20), (2, 40)):
        bpy.context.scene.frame_set(frame)
        near(thing.data.energy, power, 1e-4)


def _sight() -> float:
    bpy.context.view_layer.update()
    camera = stand_in(scene=bpy.context.scene, lens=stand_in(clip_end=0))
    Camera.see_everything(camera)
    return camera.lens.clip_end


def check_a_camera_sees_as_far_as_there_is_anything() -> None:
    assert _sight() == Technical.FARTHEST
    g.tube("Wire", [(0, 0, 0), (0, 900, 0), (0, 1800, 0)], 0.1, glow(0))
    by_wire = _sight()
    assert by_wire > 1800
    g.rounded_box("Wall", (3000, 0, 0), (3001, 1, 1), 0.01, glow(0))
    assert _sight() > max(3000, by_wire)


def check_a_saved_scene_has_its_maps_in_it() -> None:
    half = globe.np.full((4, 8), 0.5)
    name = globe.draw("half", lambda: (half, half * 0, half))
    bpy.data.images[name].use_fake_user = True
    with tempfile.TemporaryDirectory() as folder:
        file = str(Path(folder) / "scene.blend")
        _pack()
        bpy.ops.wm.save_as_mainfile(filepath=file)
        bpy.ops.wm.open_mainfile(filepath=file)
        assert globe.np.allclose(globe.read(name), 0.5)
