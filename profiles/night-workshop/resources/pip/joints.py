"""Where Pip bends. About 1 unit tall, standing at the origin and facing -Y. His left is +X."""

from engine.skeleton import Bone

SIDES = {"l": 1, "r": -1}
HEAD = (0, 0, 0.685)
EYE_X, EYE_Y, EYE_Z, EYE_RADIUS = 0.083, -0.172, 0.695, 0.043


def _pair(side: str, x: int) -> dict[str, Bone]:
    eye, elbow, wrist, ankle = x * EYE_X, (x * 0.19, -0.02, 0.28), (x * 0.235, -0.04, 0.17), x * 0.078
    return {
        f"lid-{side}": Bone("head", (eye, EYE_Y, EYE_Z), (eye, EYE_Y, EYE_Z + 0.04)),
        f"brow-{side}": Bone("head", (eye, -0.18, 0.775), (eye, -0.18, 0.80)),
        f"arm-{side}": Bone("body", (x * 0.10, -0.01, 0.37), elbow),
        f"hand-{side}": Bone(f"arm-{side}", elbow, wrist),
        f"foot-{side}": Bone("root", (ankle, 0.02, 0.13), (ankle, 0.02, 0.02)),
    }


BONES = {
    "root": Bone(None, (0, 0, 0), (0, 0, 0.1)),
    "body": Bone("root", (0, 0, 0.1), (0, 0, 0.42)),
    "head": Bone("body", (0, 0, 0.44), (0, 0, 0.95)),
    "handle": Bone("head", (0, 0.01, 0.955), (0, 0.01, 1.05)),
    "eyes": Bone("head", (0, EYE_Y, EYE_Z), (0, EYE_Y, EYE_Z + 0.05)),
    "mouth": Bone("head", (0, -0.19, 0.60), (0, -0.19, 0.63)),
    "smile": Bone("head", (0, -0.19, 0.60), (0, -0.19, 0.63)),
    "scarf1": Bone("body", (0.07, -0.12, 0.42), (0.10, -0.17, 0.33)),
    "scarf2": Bone("scarf1", (0.10, -0.17, 0.33), (0.115, -0.19, 0.24)),
    "scarf3": Bone("scarf2", (0.115, -0.19, 0.24), (0.12, -0.195, 0.16)),
    **_pair("l", SIDES["l"]),
    **_pair("r", SIDES["r"]),
}
