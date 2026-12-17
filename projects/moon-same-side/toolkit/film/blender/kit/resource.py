"""Tags reusable creative resources so people and agents can find them."""

from dataclasses import asdict, dataclass

KINDS = ("material", "lighting", "lens", "prop", "body", "character", "set", "performance", "choreography")
CATALOGUE = {}


@dataclass(frozen=True)
class Resource:
    id: str
    kind: str
    version: str
    status: str  # "provisional" until the owner approves it, then "approved"
    summary: str
    tags: tuple
    source: str
    options: dict


def resource(id, kind, version, summary, tags=(), status="provisional"):
    def tag(target):
        import inspect

        if kind not in KINDS:
            raise ValueError(f"{id}: unknown kind {kind}")
        if id in CATALOGUE:
            raise ValueError(f"{id} is registered twice")
        signature = inspect.signature(target)
        options = {
            name: repr(p.default) for name, p in signature.parameters.items() if p.default is not inspect.Parameter.empty
        }
        CATALOGUE[id] = Resource(id, kind, version, status, summary, tuple(tags), f"{target.__module__}.{target.__qualname__}", options)
        return target

    return tag


def as_rows():
    return [asdict(CATALOGUE[key]) for key in sorted(CATALOGUE)]
