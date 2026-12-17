# Lessons

Each mistake, and what now catches it.

| What went wrong                                                                           | What catches it                                                                                    |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| One edit to any Python file made every plate stale and deleted finished ones              | Per-shot cache keys; `cache-key.test.ts`. Renders never delete plates                              |
| A resumed render would have changed Pip's fur                                             | `rendering.warm_up`. No automatic test yet: it needs a furry asset in the new library (stage 3)    |
| A label was placed over the thing it explained                                            | `label-covers` and reserved label room; `production.test.ts`                                       |
| A subject stayed the subject after it was hidden                                          | `subject-hidden`                                                                                   |
| The hidden-share estimate was badly low                                                   | `wf survey --calibrate`, run by hand                                                               |
| Two surveys shared one temporary file                                                     | File names include the shot                                                                        |
| Metal went black when its light stopped reflecting                                        | Nothing automatic. Look at a full-size still: metal needs something to reflect                     |
| The wrong and right keys looked like one key                                              | Nothing automatic. The muted test: show a fresh reviewer frames without words                      |
| Timings included one-off setup                                                            | `measure.py` discards the first frame after each settings change                                   |
| Renders took 25 times longer with the laptop lid closed                                   | Nothing automatic. Use `caffeinate -i`, keep the lid open and plug in                              |
| Edited words silently dropped the recorded voice                                          | `film` refuses when a recording exists but a shot has none; `production.test.ts` in `pipeline`     |
| An interrupted survey left half a file in the cache                                       | `engine/files.py` is the only writer; `boundaries.test.ts`                                         |
| Overlapping camera moves crashed Blender                                                  | `MomentTrack` refuses them at compile time                                                         |
| A briefly held subject skipped every check, and a label was judged against the wrong view | `production.test.ts` in `core`                                                                     |
| Two shots with one name failed only after rendering                                       | The compiler refuses them                                                                          |
| The library changed but its catalogue did not                                             | The catalogue carries a hash of the Python it was made from                                        |
| Nothing compared a production with its facts                                              | `FactReview`: every shot needs a sourced fact, and a control that bends the facts must be declared |
| Every survey started its own Blender at once                                              | `concurrently`, three at a time                                                                    |
| A shot could end before its camera arrived or its label could be read                     | Both now count towards its length                                                                  |
