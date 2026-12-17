# Blender renderer

Plays plans in headless Blender, and surveys them without rendering. Final frames use Cycles. Tested with Blender 5.3.1 on an M4 Pro; set `BLENDER_PATH` if Blender is not where the macOS installer puts it.

## For a profile

In `profile.json`, `extensions` has an entry for `renderer-blender`. `src/look.ts` says what may be in it: the colour grade, a palette, the aperture, and by name the `surfaces`, `lights` and `guides`. The renderer has none of its own.

- Each surface, light and guide names a **recipe** and gives its values. A recipe is one Python file in the profile, such as `look/surfaces/enamel.py` in the folder that `recipes` names. `blender/engine/look.py` says what each kind must have.
- A `colour` is a name in the palette, or linear red, green and blue. `dim` beside it darkens it.
- `surfaces` go by role: what an asset says the surface is for. `*` answers any other.
- A guide or `lamps` may be `null`: this look answers with nothing, on purpose.
- **A shot depends only on what it uses:** those recipes, and those values. A new colour or light redraws nothing that does not have it.

## For a project's assets

Sources go in `<pack>/blender/<pack id>/`, one file per resource, published with `@resource(Contract(...))`.

- A resource is a class. It builds in `__init__`, names its parts in `anchors`, and moves only in `pose(...)`, which sets every control and is a pure function.
- Geometry comes from `engine.geometry`, cuts and edges from `engine.cutting`, and surfaces from `look.surface(role)`. Never pick a colour.
- Every role it asks for is in its `slots`. Asking for another stops the render.
- List every file it opens under `data`. A render stops if a part opens one that nobody declared, wherever it is, or calls one of Blender's importers, which cannot be watched.

## Inside

- `engine/shot.py` is the only place that reads the compiler's JSON, and `engine/files.py` and `engine/publishing.py` the only ones that write results.
- A command is a module in `engine` with a `main(job, started)`. The engine has already worked out every movement, so nothing here eases, waits or counts: play the `Track`.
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
