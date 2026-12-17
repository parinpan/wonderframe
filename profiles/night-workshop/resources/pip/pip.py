"""Pip: a small wool creature who wears a viewfinder, built like a stop-motion puppet.

About 1 unit tall, standing at the origin and facing -Y. His left is +X.
"""

from engine.look import Wardrobe
from engine.skeleton import Bend, Skeleton

from .clothes import Clothes
from .head import Head
from .joints import BONES, SIDES

# How each joint turns.
TURNS = {
    "body": ("nod", "tilt", "look"),
    "head": ("nod", "tilt", "look"),
    "arm-l": ("tilt",),
    "arm-r": ("tilt",),
    "brow-l": ("tilt",),
    "brow-r": ("tilt",),
    "scarf1": ("nod", "tilt"),
    "scarf2": ("nod", "tilt"),
    "scarf3": ("nod", "tilt"),
}
# The body also swells and shrinks, across, from front to back and upwards.
BREATHES = ("breadth", "depth", "height")

# How much wool. Full is for close-ups, where every fibre shows.
COATS = {"full": 1.0, "light": 0.7}
# How far a lid is rolled back, in degrees. Open, it rests half hidden behind the brow.
LID_OPEN, LID_SHUT = -62.0, 38.0
# It rolls this much past shut and no further, however many blinks meet. 1 is shut.
SHUT_TIGHT = 1.1
# Too small to see. Nothing may be flat, or its surface has no direction.
GONE = (0.02, 0.02, 0.02)
# A mouth narrower than this is shut.
OPENS_AT = 0.1


class Pip:
    """Moves only in `pose`."""

    controls = (
        *(f"{bone}-{turn}" for bone, turns in TURNS.items() for turn in turns),
        *(f"body-{way}" for way in BREATHES),
        *(f"{joint}-{side}-{how}" for joint, how in (("lid", "shut"), ("brow", "lift")) for side in SIDES),
        "mouth-width",
        "mouth-height",
        "smile-size",
    )

    def __init__(self, look: Wardrobe, coat: str) -> None:
        self.bones = Skeleton("Pip", BONES)
        head, clothes = Head(look, self.bones, COATS[coat]), Clothes(look, self.bones, COATS[coat])
        self.parts = {**clothes.parts, **head.parts}
        self.parts["whole"] = [*head.parts["head"], *(part for parts in clothes.parts.values() for part in parts)]
        self.moving = self.bones.moving

    def pose(self, **controls: float) -> None:
        """Set every joint."""
        told = {bone: {turn: controls[f"{_python(bone)}_{turn}"] for turn in turns} for bone, turns in TURNS.items()}
        is_open = controls["mouth_width"] > OPENS_AT
        mouth, smile = (controls["mouth_width"], 1, controls["mouth_height"]), controls["smile_size"]
        bends = {
            "body": Bend(**told["body"], scale=tuple(controls[f"body_{way}"] for way in BREATHES)),
            "mouth": Bend(scale=mouth if is_open else GONE),
            "smile": Bend(scale=GONE if is_open else (smile, 1, smile)),
            **{f"lid-{side}": _lid(controls[f"lid_{side}_shut"]) for side in SIDES},
            **{
                f"brow-{side}": Bend(**told[f"brow-{side}"], shift=(0, 0, controls[f"brow_{side}_lift"]))
                for side in SIDES
            },
        }
        for bone in {**told, **bends}:
            self.bones.pose(bone, bends.get(bone) or Bend(**told[bone]))


def _python(name: str) -> str:
    return name.replace("-", "_")


def _lid(shut: float) -> Bend:
    return Bend(nod=-(LID_OPEN + (LID_SHUT - LID_OPEN) * min(shut, SHUT_TIGHT)))


def build(look: Wardrobe, coat: str) -> Pip:
    """Make him."""
    return Pip(look, coat)
