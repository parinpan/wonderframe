# Lessons

Mistakes in shared code, and what now catches each. Lessons about one look, tool or film stay with it.

| What went wrong                                                                                         | What catches it                                                                                  |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| One film's look, format, voice settings and fact rules became everyone's defaults                       | Every choice is stated in `project.ts`; `test/architecture.test.ts` and `studio.test.ts`         |
| A finished value was multiplied by 4 in the code that used it, so the setting lied                      | Comparing finished frames, not only plates, when code moves. Profiles now state the final number |
| The schema refused a shot in which nothing happens                                                      | `studio.test.ts`. How long a still may last is the profile's choice                              |
| One edit to any Python file made every plate stale and deleted finished ones                            | Per-shot cache keys; `cache-key.test.ts`. Renders never delete plates                            |
| A label was placed over the thing it explained                                                          | `label-covers` and reserved label room; `production.test.ts`                                     |
| A subject stayed the subject after it was hidden                                                        | `subject-hidden`                                                                                 |
| Edited words silently dropped the recorded voice                                                        | A film refuses when a recording exists but a shot has none; `studio.test.ts`                     |
| Overlapping camera moves crashed the renderer                                                           | `MomentTrack` refuses them at compile time                                                       |
| A briefly held subject skipped every check, and a label was judged against the wrong view               | `production.test.ts`                                                                             |
| Two shots with one name failed only after rendering                                                     | The compiler refuses them                                                                        |
| Assets changed but their catalogue did not                                                              | The catalogue carries a hash of its sources; `studio.test.ts`                                    |
| Every survey started its own renderer at once                                                           | `concurrently`, three at a time                                                                  |
| A shot could end before its camera arrived or its label could be read                                   | Both count towards its length                                                                    |
| Trying out a refusal by running the real command would have rendered a real film had the refusal failed | Nothing automatic. Test refusals on invented projects; the `wf-develop` skill says so            |
| Renders took 25 times longer with the laptop lid closed                                                 | Nothing automatic. Use `caffeinate -i`, keep the lid open and plug in                            |
