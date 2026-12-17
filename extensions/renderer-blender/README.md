# Blender renderer

Plays plans in headless Blender, and surveys them without rendering. Final frames use Cycles. Tested with Blender 5.3.1 on an M4 Pro; set `BLENDER_PATH` if Blender is not where the macOS installer puts it.

## For a profile

In `profile.json`, `extensions` has an entry for `renderer-blender`. `src/look.ts` says what may be in it: the colour grade, a palette, the aperture, and by name the `surfaces`, `lights` and `guides`. The renderer has none of its own.

- Each surface, light and guide names a **recipe** and gives its values. A recipe is one Python file in the profile, such as `look/surfaces/enamel.py` in the folder that `recipes` names. `blender/engine/look.py` says what each kind must have.
- A `colour` is a name in the palette, or linear red, green and blue. `dim` beside it darkens it.
- `surfaces` go by role: what an asset says the surface is for. `*` answers any other.
- `lamps` are the lights that resources bring along, by what they are for, such as `candle`. The resource says how strong one is, and the look its colour.
- A guide or a lamp may be `null`: this look answers with nothing, on purpose.
- A light's recipe returns its lamps by name. `layers.stage.lights` says which of those a film may dim while it plays.
- **A shot depends only on what it uses:** those recipes, and those values. A new colour or light redraws nothing that does not have it.

## For a resource

It reads two forms, and takes `blender` where a resource has both.

### `blender`: code, for anything

A Python file beside `resource.json`, with `build(look, **options)`. Options arrive as `resource.json` names them, with `_` for `-`.

```python
"""A kettle with a lid that lifts."""

from engine import geometry as g
from engine.look import Wardrobe


class Kettle:
    def __init__(self, look: Wardrobe, size: str) -> None:
        self.lid = g.rounded_box("Lid", (-1, -1, 2), (1, 1, 2.2), 0.05, look.surface("metal-bright"))
        handle = g.rounded_box(  # its parent takes it along
            "Handle", (-0.2, -0.2, 2.2), (0.2, 0.2, 2.5), 0.05, look.surface("timber"), parent=self.lid
        )
        self.parts = {"whole": [self.lid, handle], "lid": [self.lid]}  # every name in "parts", and the objects it stands for
        self.marks = {"spout": g.empty("Spout", (1.4, 0, 1.5))}  # only if it has any
        self.moving = [self.lid]  # everything that `pose` moves

    def pose(self, lid: float) -> None:  # every control, always together
        self.lid.location.z = 0.8 * lid


def build(look: Wardrobe, size: str) -> Kettle:
    return Kettle(look, size)
```

- Every surface in `resource.json` must be asked for. One that only some options have is fine: `test/proofs/02-removing-parts.slow.ts` builds a pack's resources with each option in turn, and names a surface that none of them has.
- `pose` is a pure function: it sets everything from its numbers alone. One without controls needs no `pose` and no `moving`.
- Geometry comes from `engine.geometry`, cuts and edges from `engine.cutting`, and surfaces from `look.surface(role)`. Never pick a colour.
- Another file of its own is `from .spout import bend`. One of another resource is `from assets.<owner>.<name>.<file> import ...`, with `_` for `-`, if its owner declares that it depends on that pack.
- Where it stands, how it is turned and how large it is are the film's to say. Build around the origin.
- An empty in a part stands for everything that hangs on it, so `"whole": [root]` is enough, and includes what stands on its marks.
- `engine.skeleton` has joints that carry rigid parts and bend soft ones. A puppet with many may list `controls`, and take them as `pose(**controls)`.
- `engine.fibres` grows fur and grass, and `engine.globe` makes measured balls and maps of them. A light that the thing gives is `look.lamp(role, ...)`, or `look.sun(role, ..., only=mark)` for one that reaches nothing else.
- **What a look cannot know, give it:** `look.surface("rind", gives={"ripeness": Kept("ripe")})`. `engine.fields` has three kinds: in a map of a globe, with each point of a mesh, or by nearness to some points. `resource.json` lists them under `gives`, the recipe reads `piece.gives["ripeness"].socket(shader)`, and a difference between the two is refused.
- List every file it opens under `data`. A render stops if a part opens one that nobody declared, wherever it is, or calls one of Blender's importers, which cannot be watched.

### `model`: a glTF file, with no code

One binary `.glb`, made in any 3D program. Its names are the resource's:

| In the file       | In `resource.json` | Rules                                                                                                              |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| A node            | A part, or a mark  | A part is everything solid in the node and below it. Nodes that the definition does not name are nobody's business |
| A material's name | A surface role     | The look decides what it is made of. Whatever the file says of its colour is ignored                               |
| An animation      | A control          | The control's number is the second of the clip. Past either end it goes on as it was going                         |

- Two clips may not move the same thing, two nodes may not share a name that the definition promises, and everything must be in the one file. Each is refused.
- It has no options: those need code. So do fur, wear, and controls that depend on each other.
- Any other 3D renderer can read it too, and `test/proofs/03-another-renderer.slow.ts` holds two of them to the same promises.

## Inside

- `engine/shot.py` is the only place that reads the compiler's JSON, and `engine/files.py` and `engine/publishing.py` the only ones that write results.
- A command is a module in `engine` with a `main(job, started)`. The engine has already worked out every movement, so nothing here eases, waits or counts: play the `Track`.
- Every number is in `engine/values.py`, as technical or tuning, and the samples of each quality are in `src/quality.ts`. A number that a viewer could call a choice is an argument without a default, so that whoever shapes the thing says it.
- Editing a file re-renders only the shots that reach it.

## Lessons

| What went wrong                                                                                                              | What catches it                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| A resumed render would have changed how fur lies                                                                             | `rendering.warm_up`, and `test/proofs/08-any-order.slow.ts`                                      |
| Fur lay differently in every process. Blender lists a UV sphere's faces in a new order each time, and fur follows that order | The same proof. Grow fur on points you placed, an icosphere or a box, never on `create_uvsphere` |
| The hidden-share estimate was badly low                                                                                      | `wf survey <project> --calibrate`, run by hand                                                   |
| Two surveys shared one temporary file                                                                                        | File names include the shot                                                                      |
| Metal went black when its light stopped reflecting                                                                           | Nothing automatic. Metal needs something to reflect; look at a full still                        |
| Timings included one-off setup                                                                                               | `measure.py` discards the first frame after each settings change                                 |
| An interrupted survey left half a file in the cache                                                                          | Results are published by one rename; `test/python-boundaries.test.ts`                            |

**Cycles, not Eevee.** In one comparison of the same scene, Eevee took 10.7 s including set-up and Cycles about 5 s a frame once compiled, but Eevee left grain in soft haze and lit surfaces that should have been dark.
