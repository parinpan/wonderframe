# Step 3e: a shot is layers

**Built:** a shot is words, time and any number of layers. Each has an area, an opacity that any movement can write, and perhaps a mask. The 3D stage left the core and registers like any other kind. `docs/decisions/010-shots-are-layers.md` has the reasons and the alternatives.

| Check                                               | Result                                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| The film in production, two looks, before and after | Same plans and surveys. 9,464 values, no difference                                    |
| Three final frames, before and after                | 67.0, 66.9 and 66.8 dB                                                                 |
| Proof 5: a foreign medium, see-through and masked   | **passed**                                                                             |
| Proof 8: any order, with a layer drawn live         | **passed**                                                                             |
| Proof 4: behaviours from outside                    | **partly verified**: in Blender. In a second renderer: step 4                          |
| Proof 11: a film with no code                       | **partly verified**: words and a drawing, on finished frames. With a character: step 7 |
| `wf check` on the film in production, nothing kept  | 17.9 s and 16.9 s in its two looks                                                     |

I looked at a fade, an inset, a picture shown whole, one behind a star-shaped mask, and the proof film at full size. They look right.

**The fresh reviewer said it was not ready.** 37 of the 52 mistakes they planted survived. All 52 are now caught, and the tests pass without them. What was wrong in the code, each fixed with a test:

- **A mask could replace a picture** with the same file name, or be written over a kept one.
- **A label could point at something outside the picture,** or at something seen through a mask, and nobody was told.
- **Ordinary fades were reported as hidden subjects,** and so was one layer giving way to another.
- **A cut-off picture file stopped everything** with a message about bytes.
- **A player whose file is missing** was noticed only while rendering. So was something followed that nobody can measure.
- **A kind of layer could offer another's parts,** or ask for a field that every layer has.
- **A picture could remember the frame before.** React state, timers, CSS animation and variables outside the function are now refused.
- Film pictures may have names such as `plan (2).png`.

**Health:** the engine grew by 1,856 lines and six contracts over 3e and 3f together, which share one row in `docs/health.md`. They went into layers with their checks, the pictures a film may hold, and the preview. Nothing else explains them, so step 4 should grow the core far less.

**Tests:** none removed. One changed: the test of a layer that its own mask cuts away passed for another reason, and now tests the mask. Layer ids read `one.stage`, not `one-stage`, so tests that name them follow.

**Rules made looser, as planned:** a pack may depend on other packs, and on a renderer or compositor. Circles are refused.

**Limits**

- A 3D stage fills its area. It cannot be see-through in places.
- Nothing looks inside a picture used as a mask, so anything seen through one is reported for a person to judge.
- A title over a subject is not reported.
- A label at the side of something adds it to what the renderer measures, and so redraws that shot once, although its picture is the same.
- A renderer named on a layer that needs none is ignored.

**Departures:** none.
