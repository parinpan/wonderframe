"""What a reusable resource promises: the names a production may use, and what each one does."""

import importlib
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from typing import Any, Protocol

import bpy

KINDS = ("instrument", "set", "character", "behaviour")

# Every surface an asset may ask for. A profile decides what each one looks like.
ROLES = (
    "structure",  # the body of a thing
    "structure-cut",  # and the face where it was cut open
    "mechanism",  # parts that move or measure
    "mechanism-cut",
    "pair-a",  # two things the viewer must tell apart
    "pair-b",
    "attention",  # the one thing the viewer must follow
    "metal-bright",  # load-bearing metal
    "metal-fine",  # springs and wire
    "timber",
    "wall",
    "ware-a",
    "ware-b",
    "ware-c",
    "flame",
)


class Look(Protocol):
    """What a resource may ask of the creative profile."""

    def surface(self, role: str, name: str | None = None, **grain: str) -> bpy.types.Material:
        """Find or make the material for a role."""

    def lamp(self, location: tuple[float, float, float], power: float, radius: float) -> None:
        """Place a small practical light."""


@dataclass(frozen=True)
class Driver:
    """A control from 0 to 1. `positions` names the values worth stopping at."""

    summary: str
    positions: dict[str, float]
    start: str
    seconds: float = 1.0
    ease: str = "settle"
    # Set when moving this control bends the facts. The production's fact sheet must repeat it.
    declare: str = ""


@dataclass(frozen=True)
class Contract:
    """Everything a resource publishes. The catalogue is written from this, so it cannot drift."""

    id: str
    version: str
    summary: str
    tags: tuple[str, ...]
    status: str = "provisional"
    anchors: dict[str, str] = field(default_factory=dict)  # name -> what it is
    drivers: dict[str, Driver] = field(default_factory=dict)
    options: dict[str, tuple[str, ...]] = field(default_factory=dict)  # the first value is the default
    reveals: dict[str, dict[str, tuple[str, str]]] = field(default_factory=dict)  # anchor -> style -> driver, position
    slots: dict[str, str] = field(default_factory=dict)  # part -> role
    data: tuple[str, ...] = ()  # files it opens, relative to its own folder
    sources: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if self.kind not in KINDS:
            raise ValueError(f"{self.id}: unknown kind {self.kind}")
        unknown = set(self.slots.values()) - set(ROLES)
        if unknown:
            raise ValueError(f"{self.id}: no such role {sorted(unknown)}")
        for anchor, styles in self.reveals.items():
            for driver, position in styles.values():
                if anchor not in self.anchors or position not in self.drivers[driver].positions:
                    raise ValueError(f"{self.id}: reveal of {anchor} names something it does not have")

    @property
    def kind(self) -> str:
        """The first word of the id."""
        return self.id.split(".")[0]


@dataclass(frozen=True)
class Resource:
    """A contract, and the class that keeps it."""

    contract: Contract
    module: str
    build: Callable[..., Any]

    def as_row(self) -> dict[str, Any]:
        """Describe it for the catalogue."""
        return {**asdict(self.contract), "kind": self.contract.kind, "module": self.module}


REGISTERED: dict[str, Resource] = {}


def resource[Built](contract: Contract) -> Callable[[type[Built]], type[Built]]:
    """Publish a class as a library resource."""

    def publish(build: type[Built]) -> type[Built]:
        known = REGISTERED.get(contract.id)
        if known and known.module != build.__module__:
            raise ValueError(f"{contract.id} is registered twice")
        REGISTERED[contract.id] = Resource(contract, build.__module__, build)
        return build

    return publish


def find(resource_id: str, module: str) -> Resource:
    """Load one resource. The plan names its module, so nothing else in the library is imported."""
    importlib.import_module(module)
    return REGISTERED[resource_id]
