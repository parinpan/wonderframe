"""Timing. Everything is a pure function of the frame, so any frame can be rendered alone."""

import math

from mathutils import noise


def clamp(t):
    return max(0.0, min(1.0, t))


def settle(frame, start, length):
    t = clamp((frame - start) / length)
    return t * t * t * (t * (6 * t - 15) + 10)


def cruise(frame, start, length, ramp=0.25):
    """`ramp` is the share of the move spent accelerating, and again slowing."""
    t = clamp((frame - start) / length)
    top = 1 / (1 - ramp)
    if t < ramp:
        return top * t * t / (2 * ramp)
    if t > 1 - ramp:
        return 1 - top * (1 - t) ** 2 / (2 * ramp)
    return top * (t - ramp / 2)


def snap(frame, start, length, bounce=0.35):
    """`length` is roughly when it first arrives."""
    t = (frame - start) / length
    if t <= 0:
        return 0.0
    return 1 - math.exp(-3.2 * t) * (math.cos(math.pi * 1.5 * t) + bounce * math.sin(math.pi * 1.5 * t))


def anticipate(frame, at, length=8):
    """Ends exactly when the main action begins."""
    t = clamp((frame - (at - length)) / length)
    return math.sin(math.pi * t) ** 1.5


def blink(frame, *at):
    value = 0.0
    for start in at:
        t = frame - start
        if 0 <= t < 8:
            value = max(value, t / 2 if t < 2 else 1 - (t - 2) / 6)
    return value


def drift(frame, period=60.0, seed=0.0):
    return 2 * noise.noise((frame / period, seed, seed * 1.7))


EASES = {"settle": settle, "cruise": cruise, "snap": snap}
