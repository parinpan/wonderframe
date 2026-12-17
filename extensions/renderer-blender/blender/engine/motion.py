"""Timing. Everything is a pure function of the frame, so any frame can be rendered alone."""

import math
from collections.abc import Callable

type Ease = Callable[[float, float, float], float]

CRUISE_RAMP = 0.25  # share of a cruise spent accelerating, and again slowing
SNAP_BOUNCE = 0.35


def clamp(value: float) -> float:
    """Keep a share between 0 and 1."""
    return max(0.0, min(1.0, value))


def settle(frame: float, start: float, length: float) -> float:
    """Leave and arrive gently."""
    t = clamp((frame - start) / length)
    return t * t * t * (t * (6 * t - 15) + 10)


def cruise(frame: float, start: float, length: float) -> float:
    """Hold a steady speed between a soft start and a soft stop."""
    t = clamp((frame - start) / length)
    top_speed = 1 / (1 - CRUISE_RAMP)
    if t < CRUISE_RAMP:
        return top_speed * t * t / (2 * CRUISE_RAMP)
    if t > 1 - CRUISE_RAMP:
        return 1 - top_speed * (1 - t) ** 2 / (2 * CRUISE_RAMP)
    return top_speed * (t - CRUISE_RAMP / 2)


def snap(frame: float, start: float, length: float) -> float:
    """Overshoot, then settle. `length` is roughly when it first arrives."""
    t = (frame - start) / length
    if t <= 0:
        return 0.0
    swing = math.pi * 1.5 * t
    return 1 - math.exp(-3.2 * t) * (math.cos(swing) + SNAP_BOUNCE * math.sin(swing))


EASES: dict[str, Ease] = {"settle": settle, "cruise": cruise, "snap": snap}
