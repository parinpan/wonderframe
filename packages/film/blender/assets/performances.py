"""Acting for Pip. Each performance is a pose for a frame; layer them with `blend`."""

from assets.pip import Move, alive, blend, scaled
from kit.motion import anticipate, blink, snap
from kit.resource import resource

DOWN = {
    "head": Move(nod=-7, tilt=-3, look=-9), "lid_L": Move(nod=0.22), "lid_R": Move(nod=0.22),
    "brow_L": Move(shift=(0, 0, -0.004)), "brow_R": Move(shift=(0, 0, -0.004)),
}
AWE = {
    "head": Move(nod=15, tilt=4, look=4), "body": Move(nod=3),
    "brow_L": Move(shift=(0, 0, 0.013), tilt=-8), "brow_R": Move(shift=(0, 0, 0.013), tilt=8),
    "arm_L": Move(tilt=-7), "arm_R": Move(tilt=7),
    "scarf1": Move(nod=3), "scarf2": Move(nod=3),
}


@resource("performance.notice", "performance", "1.0.0", "Pip is elsewhere, notices something above, and is struck by it.", ["hook", "wonder", "character"])
def notice(frame, look_at, struck_at):
    """`look_at`: the head starts to lift. `struck_at`: the mouth falls open."""
    lift = snap(frame, look_at, 11, 0.25)
    struck = snap(frame, struck_at, 8, 0.4)
    shut = blink(frame, look_at - 1, struck_at + 26)
    lids = Move(nod=shut * 0.9 - 0.05 * struck)
    pose = blend(
        alive(frame, 0.8),
        scaled(DOWN, 1 - lift),
        scaled(AWE, 0.72 * lift + 0.28 * struck),
        scaled({"head": Move(nod=-5), "body": Move(nod=-2, scale=(1.02, 1.02, 0.97))}, anticipate(frame, look_at, 9)),
        {"lid_L": lids, "lid_R": lids},
    )
    if struck > 0.02:
        open_by = min(1.1, struck)
        pose["mouth"] = Move(scale=(0.35 + 0.5 * open_by, 1, 0.2 + 0.7 * open_by))
    return pose


@resource("performance.follow", "performance", "1.0.0", "Pip tracks a moving thing with the head, a beat late, with brows that keep up.", ["curious", "character"])
def follow(frame, look, nod):
    """`look` and `nod` are functions of the frame, in degrees toward the subject."""
    late = 4
    return blend(alive(frame, 0.25, 7), {
        "head": Move(look=look(frame - late) * 0.75, nod=nod(frame - late), tilt=look(frame - late) * 0.10),
        "body": Move(look=look(frame - 9) * 0.22, nod=-5),
        "brow_L": Move(shift=(0, 0, 0.004 + 0.00012 * look(frame))), "brow_R": Move(shift=(0, 0, 0.004 - 0.00012 * look(frame))),
    })
