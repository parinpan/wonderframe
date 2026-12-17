# Lessons

Mistakes in shared code, and what now catches each. Lessons about one look, tool or film stay with it.

| What went wrong                                                                                            | What catches it                                                                                      |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| One film's look, format, voice settings and fact rules became everyone's defaults                          | Every choice is stated in `project.json`; `test/architecture.test.ts` and `studio.test.ts`           |
| A finished value was multiplied by 4 in the code that used it, so the setting lied                         | Comparing finished frames, not only plates, when code moves. Profiles now state the final number     |
| The schema refused a shot in which nothing happens                                                         | `studio.test.ts`. How long a still may last is the profile's choice                                  |
| One edit to any Python file made every plate stale and deleted finished ones                               | Per-shot cache keys; `cache-key.test.ts`. Renders never delete plates                                |
| A label was placed over the thing it explained                                                             | `label-covers` and reserved label room; `production.test.ts`                                         |
| A subject stayed the subject after it was hidden                                                           | `subject-hidden`                                                                                     |
| Edited words silently dropped the recorded voice                                                           | A film refuses when a recording exists but a shot has none; `studio.test.ts`                         |
| Overlapping camera moves crashed the renderer                                                              | `MomentTrack` refuses them at compile time                                                           |
| A briefly held subject skipped every check, and a label was judged against the wrong view                  | `production.test.ts`                                                                                 |
| Two shots with one name failed only after rendering                                                        | The compiler refuses them                                                                            |
| Assets changed but their catalogue did not                                                                 | There is no catalogue any more. A resource is read when it is named, and what is built must match it |
| Every survey started its own renderer at once                                                              | `concurrently`, three at a time                                                                      |
| A shot could end before its camera arrived or its label could be read                                      | Both count towards its length                                                                        |
| Trying out a refusal by running the real command would have rendered a real film had the refusal failed    | Nothing automatic. Test refusals on invented projects; the `wf-develop` skill says so                |
| Renders took 25 times longer with the laptop lid closed                                                    | Nothing automatic. Use `caffeinate -i`, keep the lid open and plug in                                |
| An edit during a render stored the wrong picture under a valid key                                         | Renders read private copies; `test/proofs/09-breaking-cache.slow.ts`                                 |
| A colour setting in the shell changed a picture but not its key                                            | Blender starts with a bare environment; `surroundings.test.ts`                                       |
| A stray `.DS_Store` would have stopped every command a day later                                           | `work-folder.test.ts`                                                                                |
| A bundle was rebuilt for every command, because it is cached by the path of its entry file                 | The entry file names only the skin. `wf bench --jobs` showed it                                      |
| Values moved between languages were compared only by a script nobody else had                              | A table of old values in `values.test.ts`. Plant mistakes in what moved, not only in what is new     |
| A proof passed only because a full disk happened to have room left                                         | It now frees space first, as a person would                                                          |
| Two jobs shared the machine, so one looked slower                                                          | Nothing automatic. Time with nothing else running, and repeat in the order new, old, new             |
| JSON keeps the last of two equal keys, so a choice or a line could vanish                                  | `readData` refuses them; `installed.test.ts`                                                         |
| `constructor` passed as a part, because every object answers to that name                                  | Names that people type go through `lookUp`                                                           |
| Two films in a proof differed by their length, so their cameras crept differently and one looked changed   | Compare the plans before blaming the pictures                                                        |
| A proof's pass mark was set before anyone measured what right and wrong score                              | Write both scores beside the mark, as proof 8 does                                                   |
| The preview never showed a look's own typeface. Remotion names fonts by folder there, and ours is above it | Open what you build. `remotion.config.ts` now names fonts as renders do                              |
| A rule for subjects, that they need room in the safe area, also refused decoration in a corner             | A kind asks for that room only if it needs it; `layers.test.ts`                                      |
| A proof compared a film with one opened in the same folder and environment, so some leaks showed in both   | Compare with one made alone, first, somewhere clean                                                  |
| Most mistakes planted in who draws which layer went unnoticed, because every test had one layer            | Tests with two layers and two artists; `layer-work.test.ts`, `layers.test.ts`                        |
| A test named for a mask passed because its area was small                                                  | Change one thing at a time, and plant the mistake the test is named for                              |
| A new kind of test file was never run, because the runner looked for `.ts` only                            | Watch a new test fail once before trusting it                                                        |
| Progress was reported from a run that had not finished                                                     | Count the results, not the absence of failures                                                       |
| A commit went in with nine proofs failing, because the run was piped into `tail`, which reported success   | Write a long run to a file, and read its counts. The `wf-develop` skill says so                      |
| A huge phrase limit made captions look for even lines for minutes                                          | They start from the width of the words; `narration.test.ts`                                          |
| The preview died, and left its server running, when a drawing was moved away                               | A problem is told without reading the project; `live-window.test.ts`, `run.test.ts`                  |
| A second preview opened the first film, and said nothing                                                   | Each starts a server of its own; `command.test.ts`                                                   |
| 25 of 39 mistakes planted in the preview went unnoticed, some of them unmarked wrong pictures              | Test what a person sees, not only what is computed; `live-film.test.tsx`                             |
| A window that failed on the first try was never shown that edit                                            | Found by a new test. Any showing is tried again; `live-preview.test.ts`                              |
| A model posed at rest was measured where its clip had it on the scene's present frame                      | Everything is posed at 0 once it is read; proof 3, where two renderers must agree                    |
| A movement that overshoots stopped dead at the end of a model's clip                                       | Clips go on past their ends; proof 4, in both renderers                                              |
| A renderer's key covered the whole look, so a new colour redrew everything                                 | Proof 10 changes one thing at a time and counts what is drawn                                        |
| Shared caption code held the glow and grain of the first film                                              | Numbers that draw live in one table or in a look; `test/architecture.test.ts`                        |
