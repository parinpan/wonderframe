"""A resolved shot, as the compiler describes it. The only place that reads its JSON."""

from dataclasses import dataclass
from typing import Any, Self

from .motion import EASES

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
class Part:
    """A library resource with its options chosen."""

    id: str
    module: str
    options: dict[str, str]

    @classmethod
    def from_plan(cls, plan: Plan) -> Self:
        """Read one part of the plan's set or cast."""
        return cls(plan["id"], plan["module"], plan["options"])


@dataclass(frozen=True)
class ControlMove:
    """One change of a control."""

    frame: int
    length: int
    start: float
    end: float
    ease: str

    def progress_at(self, frame: float) -> float:
        """How much this move has added by a frame."""
        return (self.end - self.start) * EASES[self.ease](frame, self.frame, self.length)


@dataclass(frozen=True)
class ControlTrack:
    """A control through the whole shot."""

    rest: float
    moves: tuple[ControlMove, ...]

    @classmethod
    def from_plan(cls, plan: Plan) -> Self:
        """Read one driver track."""
        moves = (ControlMove(m["frame"], m["length"], m["from"], m["to"], m["ease"]) for m in plan["moves"])
        return cls(plan["start"], tuple(moves))

    def value_at(self, frame: float) -> float:
        """Where the control stands on a frame."""
        return self.rest + sum(move.progress_at(frame) for move in self.moves)


@dataclass(frozen=True)
class Glance:
    """The viewer's eye travelling to an anchor."""

    frame: int
    length: int
    on: str


@dataclass(frozen=True)
class CameraMove:
    """The camera travelling to a framing of an anchor."""

    frame: int
    length: int
    on: str
    framing: str


@dataclass(frozen=True)
class Shot:
    """Everything needed to build, light and film one shot."""

    id: str
    fps: int
    frames: int
    size: Size
    picture_area: Area
    set: Part
    cast: dict[str, Part]
    stage_for: str
    controls: dict[str, dict[str, ControlTrack]]
    camera: tuple[CameraMove, ...]
    attention: tuple[Glance, ...]
    watch: tuple[str, ...]

    @classmethod
    def from_plan(cls, plan: Plan) -> Self:
        """Translate the compiler's plan into our own terms."""
        return cls(
            id=plan["id"],
            fps=plan["fps"],
            frames=plan["durationInFrames"],
            size=Size(**plan["size"]),
            picture_area=Area(**plan["pictureArea"]),
            set=Part.from_plan(plan["set"]),
            cast={alias: Part.from_plan(part) for alias, part in plan["cast"].items()},
            stage_for=plan["stageFor"],
            controls={
                alias: {name.replace("-", "_"): ControlTrack.from_plan(track) for name, track in tracks.items()}
                for alias, tracks in plan["drivers"].items()
            },
            camera=tuple(CameraMove(**move) for move in plan["camera"]),
            attention=tuple(Glance(**glance) for glance in plan["attention"]),
            watch=tuple(plan["watch"]),
        )

    @property
    def last_frame(self) -> int:
        """The last frame a viewer sees."""
        return self.frames - 1

    @property
    def keyed_frames(self) -> range:
        """Every frame, and one either side so motion blur has somewhere to go."""
        return range(-1, self.frames + 2)
