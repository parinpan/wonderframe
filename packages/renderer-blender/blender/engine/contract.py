"""What a reusable resource promises: the names a production may use, and what each one does."""

import inspect
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path

KINDS = ("instrument", "set", "character", "behaviour")

# Every surface an asset may ask for. A profile decides what each one looks like.
ROLES = (
    "structure", "structure-cut",    # the body of a thing, and the face where it was cut open
    "mechanism", "mechanism-cut",    # parts that move or measure
    "pair-a", "pair-b",              # two things the viewer must tell apart
    "attention",                     # the one thing the viewer must follow
    "metal-bright", "metal-fine",    # load-bearing metal; springs and wire
    "timber", "wall", "ware-a", "ware-b", "ware-c", "flame",
)

CATALOGUE = {}


@dataclass(frozen=True)
class Driver:
    """A control from 0 to 1. `positions` names the values worth stopping at."""

    summary: str
    positions: dict
    start: str
    seconds: float = 1.0
    ease: str = "settle"
    # Set when moving this control bends the facts, so the production must declare it.
    declare: str = ""


@dataclass(frozen=True)
class Anchor:
    """A named place. It is wherever its parts are, so it can never drift from them."""

    summary: str


@dataclass(frozen=True)
class Resource:
    id: str
    kind: str
    version: str
    status: str
    summary: str
    tags: tuple
    module: str
    anchors: dict
    drivers: dict
    options: dict  # name -> allowed values, the first being the default
    reveals: dict  # anchor -> style -> [driver, position]
    slots: dict    # part -> role
    data: tuple    # files this resource opens, relative to its own folder
    sources: tuple
    build: type = field(repr=False, compare=False)


def resource(id, version, summary, *, tags=(), status="provisional", anchors=None, drivers=None, options=None, reveals=None, slots=None, data=(), sources=()):
    def tag(target):
        kind = id.split(".")[0]
        if kind not in KINDS:
            raise ValueError(f"{id}: unknown kind {kind}")
        if id in CATALOGUE and CATALOGUE[id].module != target.__module__:
            raise ValueError(f"{id} is registered twice")
        unknown = set((slots or {}).values()) - set(ROLES)
        if unknown:
            raise ValueError(f"{id}: no such role {sorted(unknown)}")
        for anchor, styles in (reveals or {}).items():
            for driver, position in styles.values():
                if anchor not in anchors or position not in drivers[driver].positions:
                    raise ValueError(f"{id}: reveal of {anchor} names something it does not have")
        CATALOGUE[id] = Resource(id, kind, version, status, summary, tuple(tags), target.__module__, anchors or {}, drivers or {}, options or {}, reveals or {}, slots or {}, tuple(data), tuple(sources), target)
        return target

    return tag


def find(id, module):
    """The module is named by the catalogue, so only the resources a shot uses are loaded."""
    __import__(module)
    return CATALOGUE[id]


def data_files(entry):
    folder = Path(inspect.getfile(sys.modules[entry.module])).parent
    return [folder / name for name in entry.data]


def as_rows():
    rows = []
    for key in sorted(CATALOGUE):
        row = asdict_without_build(CATALOGUE[key])
        rows.append(row)
    return rows


def asdict_without_build(entry):
    values = {name: getattr(entry, name) for name in entry.__dataclass_fields__ if name != "build"}
    values["anchors"] = {name: anchor.summary for name, anchor in entry.anchors.items()}
    values["drivers"] = {name: asdict(driver) for name, driver in entry.drivers.items()}
    return values
