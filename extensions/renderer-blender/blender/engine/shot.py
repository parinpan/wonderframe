"""A resolved shot, as the compiler describes it. The only place that reads its JSON."""

import math
from dataclasses import dataclass
from typing import Any, Self

from mathutils import Vector

type Plan = dict[str, Any]


@dataclass(frozen=True)
class Size:
    """The picture, in pixels."""

    width: int
    height: int


@dataclass(frozen=True)
class Area:
    """A rectangle in the picture, in pixels from the top left."""

    left: float
    top: float
    width: float
    height: float


@dataclass(frozen=True)
class Stand:
    """Where a shape stands. `on` is somebody's mark, such as `stage.hook`, or nothing when only its place is told."""

    on: str | None
    at: tuple[float, float, float]
    turn: tuple[float, float, float]  # degrees
    size: float


@dataclass(frozen=True)
class Piece:
    """One shape to build, with its options chosen."""

    id: str
    options: dict[str, str]
    surfaces: dict[str, str]  # what each is for, and what it is for in this look
    stand: Stand | None

    @classmethod
    def from_plan(cls, plan: Plan) -> Self:
        """Read one of the plan's cast."""
        return cls(plan["id"], plan["options"], plan["surfaces"], plan["stand"] and Stand(**plan["stand"]))


@dataclass(frozen=True)
class Track:
    """A value for every keyed frame. The engine works them out, and we only play them."""

    first: int
    values: tuple[float, ...]

    def at(self, frame: int) -> float:
        """Return the value on a keyed frame."""
        if frame < self.first:
            raise IndexError(f"there is no value for frame {frame}")
        return self.values[frame - self.first]


@dataclass(frozen=True)
class Glance:
    """The viewer's eye travelling to a part."""

    frame: int
    length: int
    on: str
    progress: Track


@dataclass(frozen=True)
class Framing:
    """How to look at a subject."""

    around: float  # degrees
    above: float  # degrees
    focal: float
    fstop: float
    fill: float  # the share of the picture area the subject takes

    @property
    def away(self) -> Vector:
        """The direction from the subject back to the camera."""
        around, above = math.radians(self.around), math.radians(self.above)
        return Vector((math.sin(around) * math.cos(above), -math.cos(around) * math.cos(above), math.sin(above)))


@dataclass(frozen=True)
class CameraMove:
    """The camera travelling to a framing of a part."""

    frame: int
    length: int
    on: str
    framing: Framing
    progress: Track


@dataclass(frozen=True)
class Shot:
    """Everything needed to build, light and film one shot."""

    id: str
    name: str
    fps: int
    frames: int
    size: Size
    picture_area: Area
    cast: dict[str, Piece]  # by path, the set first
    light_for: str
    lamps: dict[str, Track]  # how strong each is that the film can move, as a share of its usual strength
    creep: float  # how much closer the camera comes from start to end
    controls: dict[str, dict[str, Track]]
    around: dict[str, Track]
    camera: tuple[CameraMove, ...]
    attention: tuple[Glance, ...]
    elapsed: Track
    watch: tuple[str, ...]

    @classmethod
    def from_plan(cls, plan: Plan) -> Self:
        """Translate the compiler's plan into our own terms."""

        def track(values: list[float]) -> Track:
            return Track(plan["firstKey"], tuple(values))

        def travelling(moment: Plan) -> Plan:
            return {**moment, "progress": track(moment["progress"])}

        return cls(
            id=plan["id"],
            name=plan["name"],
            fps=plan["fps"],
            frames=plan["durationInFrames"],
            size=Size(**plan["size"]),
            picture_area=Area(**plan["pictureArea"]),
            cast={path: Piece.from_plan(piece) for path, piece in plan["cast"].items()},
            light_for=plan["lightFor"],
            lamps={name: track(values) for name, values in plan["lamps"].items()},
            creep=plan["creep"],
            controls={
                alias: {name: track(values) for name, values in controls.items()}
                for alias, controls in plan["controls"].items()
            },
            around={name: track(values) for name, values in plan["around"].items()},
            camera=tuple(
                CameraMove(**{**travelling(move), "framing": Framing(**move["framing"])}) for move in plan["camera"]
            ),
            attention=tuple(Glance(**travelling(glance)) for glance in plan["attention"]),
            elapsed=track(plan["elapsed"]),
            watch=tuple(plan["watch"]),
        )

    @property
    def last_frame(self) -> int:
        """The last frame a viewer sees."""
        return self.frames - 1

    @property
    def keyed_frames(self) -> range:
        """Every frame that has values: all a viewer sees, and a few either side for motion blur."""
        return range(self.elapsed.first, self.elapsed.first + len(self.elapsed.values))
