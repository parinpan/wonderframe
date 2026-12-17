"""Talking to whoever started the render."""

MARK = "WF"


def say(message: str) -> None:
    """Print a line for people. Everything else Blender prints is hidden unless it fails."""
    print(f"{MARK} {message}", flush=True)  # noqa: T201
