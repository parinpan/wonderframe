# Step 7: the rest of the old library, moved

**Built:** every piece of the old film's library that was left is now in the library of the world it belongs to, or listed with the reason it stays behind. Two scenes show the last of them beside their originals: a view over a valley, with the cloud, the wide lens and the houses, and a character sheet, with the bench light and the floor. Proof 11 is complete: a film with a character in it holds nothing but data and one picture.

Shared code gained one verb, `slide`, in the pack `staging`: it moves any control along at a steady speed. Nothing in the engine changed.

**Work stops here,** for the owner to say whether step 8 may begin.

## What moved

| Piece                         | Where it went                                                   | How it was compared                     |
| ----------------------------- | --------------------------------------------------------------- | --------------------------------------- |
| A bank of cloud, and a streak | A resource and a surface recipe of the world, with two surfaces | The valley, beside the original         |
| Its drift                     | The new verb, with the speed in the film                        | The same frames, the cloud where it was |
| The wide lens                 | A framing of the world                                          | The valley                              |
| The houses and the village    | Already moved, never seen until now                             | The valley                              |
| The bench light               | A light of the world, worked out from the character's own size  | The character sheet                     |
| The floor                     | A resource of the world. It was drawn inside the old sheet      | The character sheet                     |

**Not moved, on purpose:** the old 2D stage and its simpler Three.js models, which the Blender pieces replace. They are in the archive's source, and differ from the old film's copies in how they name their imports and one comment. Also the film's own shots, and the numbers that were only that film's.

## The pairs

Each original was drawn again in the old engine, frame 0 first, into a temporary folder. The copy was drawn in this engine with the original's camera, lights, air and pose, worked out by the original's own code.

| Scene      | Copy against the original | The original against itself | The original with other noise |
| ---------- | ------------------------- | --------------------------- | ----------------------------- |
| The valley | 51.6, 52.4 and 51.0 dB    | 66.5 and 66.6 dB            | 41.4 dB                       |
| The sheet  | 34.8 to 46.1 dB           | 65.8 to 67.6 dB             | 34.9 to 46.0 dB               |

- **The valley** differs only in noise in the grass and fur, and a thin line at the edge of the globe in the sky. The first copy was 43.7 dB away: it built that globe at its coarsest detail, where the original used its finest.
- **The sheet** is as far from its original as another seed of noise is. In the two engines the noise does not fall the same way here, and nobody found why, so the numbers can say no more. Side by side and in a picture of their differences, at full size, only fur and grain differ.
- The colour of the whole frame is within 0.0004 in every pair.

## What was checked

| Check                                             | Result                                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| The whole suite, with everything that renders     | 563 quick tests and 129 rendered ones, exit code 0                                |
| The finished production                           | All 794 files as they were                                                        |
| The film in production, in both looks             | Same plans and surveys. 9,464 values, no difference                               |
| Three of its final frames                         | 67.0, 66.9 and 66.8 dB, where 60 counts as the same                               |
| Proof 11 on the world's two films                 | Both hold only data and pictures, survey cleanly, and are drawn from their layers |
| Planted mistakes, on a copy that passed untouched | 12, all caught in the end. 4 got through at first, and each has a test now        |

## The proofs

| Status              | Proofs                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------- |
| **Passed**          | 1 to 12, 15 and 16. 11 is complete now                                                    |
| **Partly verified** | 13: restored from this Mac only (step 10). 14: the owner has not confirmed the objectives |
| **Blocked**         | Nothing now. Step 10 needs storage apart from this Mac                                    |
| **Failed**          | None                                                                                      |

## Planted mistakes

| Mistake                                                       | Caught by                                           |
| ------------------------------------------------------------- | --------------------------------------------------- |
| The new verb forgets when its cue was heard                   | Its test                                            |
| A world's film holds a code file                              | Proof 11                                            |
| The same, hidden in the film's `plates` folder                | Proof 11 and the architecture test, **after a fix** |
| A project's `plates` folder holds code                        | The architecture test, after the same fix           |
| Every layer of a film faded out                               | The survey: its subject is hidden                   |
| The compositor draws no layers                                | Proof 11, **after a fix**                           |
| A verb is told a field it does not have, and not one it needs | `wf check`                                          |
| The world keeps no films, so proof 11 checks nothing          | Proof 11, with a new test                           |
| Accepting a benchmark rewrites every shot's baseline          | A new test                                          |
| A hidden script with no ending, in a world's film             | Proof 11, **after a fix**                           |
| Accepting a benchmark never tightens a faster shot            | A new test                                          |
| The milestone report names a film's word                      | The architecture test                               |

## What the fresh reviewer found

**They said it was not ready.** The migration itself they found faithful: the cloud's shader node for node, the floor and the light numbers line by line, and the cloud's drift. Each defect is fixed:

- **`npm run check` failed,** because this report named a word from one film. Shared documents may not.
- **Proof 11 passed with code in a film's `plates` folder,** which the tests skipped as not ours. Only installed folders are skipped now, there and in the architecture test.
- **Proof 11 would pass if no film were found.** A test now fails then.
- **The world's list of creative values had an old number** for the sheet's lens. It was generated again.
- **Accepting the valley's first benchmark gave the three other scenes new baselines,** with a reason that was untrue of them, and looser memory for one. The fault was the engine's: `wf bench --accept` replaced every shot it measured. It replaces only what was worse or new now, and their old baselines are back.
- **The proof table still said proof 11 was partly verified.**

**Two were kept, as written debt:** the new verb repeats the steady part of `spin`, whose numbers are degrees, and joining them would change every film that uses it; and the floor would fit a shared pack, but stays with the world until a second one wants it. They also noted that the world's light and lens for the sheet carry the old film's numbers. Those are in the list for the owner.

**The same reviewer checked the fixes again,** by experiment, and all six held. They found two more, now fixed and tested:

- **A hidden file with no ending, such as a script, passed proof 11.** Only names that a computer leaves by itself, such as `.DS_Store`, are skipped now.
- **Accepting could only loosen limits, and said nothing.** A shot that became clearly faster gets a tighter baseline now, and the command names each baseline it changed. Decision 015 has the reasons.

## Speed

| What                                        | Original engine       | Now                                                                                             |
| ------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| A frame of the valley, its own camera       | 9.2, 7.7 and 7.5 s    | 9.3, 7.6 and 7.5 s                                                                              |
| The sheet's four views                      | 9.1 s, in one Blender | 14.5 s, in four, each started anew. The face alone: 3.1 s drawing, against 3.9 s with the start |
| A final frame of the valley in the showcase |                       | 8.2 s, 3.6 GB at the peak                                                                       |
| A final frame of the sheet                  |                       | 4.0 s, 2.2 GB at the peak                                                                       |
| The sheet over 300 frames                   |                       | 1.4 GB at the end, after 1.9 GB early: no growth                                                |

## Health

| What             | Before step 7 | Now    |
| ---------------- | ------------- | ------ |
| Engine lines     | 8636          | 8670   |
| Extension lines  | 5999          | 6016   |
| Profile lines    | 1966          | 2054   |
| Contracts        | 27            | 27     |
| Code in one film | 0             | 0      |
| `npm run check`  | 15.2 s        | 15.0 s |

- **The engine grew by 34 lines,** all of them how a baseline is accepted.
- **The world grew by 88 lines of code:** the cloud, its surface and the floor. Its two films hold none.
- **Five extensions still have one user each,** the same five as before. The new verb is in a pack that several films use.

## Limits and debt

- **Nobody has judged motion or sound** in the two new scenes. The pairs are stills.
- **The showcase's valley is not the original's picture.** Words sit at the top in this world, and covered the globe in the sky, so it hangs lower, further right and smaller there. The lower half of the picture is grass.
- **The sheet's numbers prove less than the valley's,** for the reason above.
- **A script with no ending in its name, in a project's folder, is not found by the architecture test,** which looks for code by its ending. Proof 11 finds one in a film that a world keeps.
- **Every value the two scenes added is provisional.** They are in the world's list of creative values for the owner, beside the rest.

## Departures from the plan

- **The character sheet is a film of its own,** not a scene of the showcase. The showcase holds each scene to a sourced fact, and a sheet has none.

## Tests removed or changed

- **None was removed, and no limit was loosened.**
- Proof 11 gained a test for each film that a world keeps, and one that there is such a film. A test workspace now opens those films as `wf` does.
- The architecture test looks for code in a film's `plates` and caches too, so it is stricter.
- A test of `wf bench --accept` was added.
- The world's benchmark gained baselines for its two new scenes. Those of its other scenes are as they were.
