# Step 4: resources, looks and packs anyone can add

**Built:** a resource has one definition, one owner and any number of forms. A look is plain data. Packs bring things, movements and meanings, and may build on packs. A film names what it wants, or what it should _mean_, and holds no code. `docs/decisions/012-resources-have-owners.md` has the reasons and the alternatives.

**Work stops here.** Nothing from the finished production has moved. That waits for the owner.

## What was checked

| Check                                                        | Result                                                                           |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| The whole suite, with everything that renders                | 426 quick tests and 105 rendered ones, exit code 0. Two more were added after it |
| The finished production                                      | All 794 files as they were                                                       |
| The film in production, in both looks, before and after      | Same plans and surveys. 9,464 values, no difference                              |
| Three of its final frames, before and after                  | 67.0, 66.9 and 66.8 dB, where 60 counts as the same. Looked at, at full size     |
| One invented film in two renderers that share no code        | Same plans, and the same things in the same places, within a pixel               |
| 34 planted mistakes, after the review, on a copy that passed | All caught                                                                       |

## The proofs

| Status              | Proofs                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Passed**          | 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15                                                                                                                                                                     |
| **Partly verified** | 9: a final is not yet compared with a lock (step 6). 11: no character yet (step 7). 13: restored from this Mac only (step 10). 14: no fur yet (step 5), and the owner has not confirmed the objectives |
| **Deferred**        | Nothing that was due now                                                                                                                                                                               |
| **Blocked**         | Nothing now. Step 10 needs storage apart from this Mac                                                                                                                                                 |
| **Failed**          | None                                                                                                                                                                                                   |

## What the fresh reviewer found

**They said it was not ready.** 24 of their 37 planted mistakes went unnoticed, and eleven defects were real. Each is fixed, with a test that fails without the fix:

- **An approved default hid an unapproved one** with the same name, so a final could have used it.
- **A thing inside another lost its new surface** in Blender when it shared a mesh with its twin.
- **A control with a dash in its name** did not move a `model`.
- **`wf check` passed a film whose claims nobody had measured.** It now says which, and a preview measures them while it plays.
- **A renamed part was not measured again.** The key held the code, not what the definition promises.
- **A surface that only one option has** was refused.
- **Two things with one name in a model** were accepted, and one of them was ignored.
- **A shot was drawn again when only the wording of a request changed.**
- **A misspelt name among the options of a meaning** was ignored.
- **One broken resource stopped every search.**
- **A surface called `constructor`** broke the build.

## Two mistakes of mine

- **`a7e4886` was committed, and reported, as passing while nine proofs failed.** I read the result of a piped command. `0ee1112` repaired it, and the `wf-develop` skill now forbids it.
- **My first check of the planted mistakes was worthless.** It ran on a copy that failed anyway, so everything looked caught. Repeated on a copy that passes, three had got through. Their tests are now stricter.

## Speed

| Command, on the same film                        | Beside 10 things and no other film | Beside 5,000 things and 1,000 films |
| ------------------------------------------------ | ---------------------------------- | ----------------------------------- |
| `wf check`, whole command                        | 1                                  | 0.99 times, 0.58 s                  |
| `wf resources`, whole command                    | 1                                  | 1.02 times, 0.17 s                  |
| `wf check`, each of 100 shots against each of 10 | 0.83 times, 0.74 s in all          | Not measured                        |

Rendering is as fast as it was. The film in production keeps its own table, in its `docs`.

## Health

| What             | Before step 4 | Now    |
| ---------------- | ------------- | ------ |
| Engine lines     | 6142          | 7449   |
| Extension lines  | 3539          | 4674   |
| Profile lines    | 534           | 492    |
| Contracts        | 24            | 26     |
| Code in one film | 556           | 0      |
| `npm run check`  | 8.6 s         | 13.2 s |

- **The engine grew by 1,307 lines, and the last report said it would hardly grow.** That was wrong. They are definitions, putting things together, meanings, finding things by name, and who stands where. No renderer could have done them without doing them twice.
- **Three extensions have one user:** `formats-social`, `pack-mechanisms` and `review-facts`. Only one film is in production, so this says little yet.

## Limits and debt

- `whole` of something does not include what it contains.
- What a film chose for a container's options is not passed on to what is inside.
- A new colour for a look's small lamps redraws shots that have none.
- A misspelt _owner_ among the options of a meaning cannot be noticed, because it may belong to another look.
- `wf check` believes nothing it has not measured, but it does not measure. Only drawing or a preview does.
- The flat renderer exists for the proofs. A second renderer for real films is not built.
- Not checked: models with skeletons or shape keys, sound, the preview window since step 3f, and any computer but this Mac.

## Departures from the plan

- **Left for step 5, where something first needs them:** controls on lights, joints, derived maps, a view distance chosen by the set, and data for surface recipes.
- **A meaning's answer cannot state a default option yet.** `wf check` asks the film.
- **Every package is tested alone every time.** Reusing the last result for unchanged ones was not built, because all of them take about 25 s.
- A profile lists its settings under the full name of the part, such as `renderer-blender`.
- The compositor has no table of numbers, because its drawing code no longer holds any. Its marks and storyboard are left to judgement.

## Tests removed or changed

- **Two removed, because what they guarded is gone:** a catalogue refused once its files changed (it is no longer kept), and two packs with the same name for something (names now start with their owner).
- **Three in `architecture.test.ts` replaced by stronger ones:** a film may hold no code at all, its own resources are held to their definitions, and a resource may not choose its colour.
- Two in `cast.test.ts` expected the wording of a request in the plan. It was removed, as the cause of the needless drawing above, and they now test that it is absent.
- The limit of 10% on a larger library is still only reported until the owner confirms it. One of 15% now fails at once.
