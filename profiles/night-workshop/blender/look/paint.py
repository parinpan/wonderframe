"""What several surfaces share."""

from engine.shader import Colour, Shader, Socket


def dim(colour: Colour, amount: float) -> Colour:
    """Darken a colour without changing its hue."""
    red, green, blue = colour
    return red * amount, green * amount, blue * amount


def lift(colour: Colour, gain: float, add: float) -> Colour:
    """Lighten a colour, towards grey by `add`."""
    red, green, blue = (min(1.0, channel * gain + add) for channel in colour)
    return red, green, blue


def principled(s: Shader, **inputs: float | tuple[float, ...] | Socket) -> Socket:
    """Make Blender's one surface for everything."""
    return s.node("ShaderNodeBsdfPrincipled", **inputs).outputs[0]
