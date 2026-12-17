# Blender renderer

Plays plans in headless Blender, and surveys them without rendering. Final frames use Cycles. Tested with Blender 5.3.1 on an M4 Pro; set `BLENDER_PATH` if Blender is not where the macOS installer puts it.

## For a profile

`looks['renderer-blender'] = { path, package }`: a folder, and a Python package in it whose `Look` meets `ProfileLook` in `blender/engine/look.py`. It decides surfaces by role, lights by mood, lenses, colour grade, shutter, bloom and whatever draws the eye. The renderer has none of its own.

## For a project's assets

Sources go in `<pack>/blender/<pack id>/`, one file per resource, published with `@resource(Contract(...))`.

- A resource is a class. It builds in `__init__`, names its parts in `anchors`, and moves only in `pose(...)`, which sets every control and is a pure function.
- Geometry comes from `engine.geometry`, cuts and edges from `engine.cutting`, and surfaces from `look.surface(role)`. Never pick a colour.
- A set may name a `mood`, the kind of light it asks the look for.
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
