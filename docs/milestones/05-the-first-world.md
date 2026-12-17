# Step 5: the hardest scenes, and what they asked of the contracts

**Built:** the character, the sets, the globes and the machine of the first film are in the shared library now, each part with one owner. Three scenes made of them are drawn by the shared renderer. `docs/decisions/013-a-world-moves-in.md` has the reasons and the alternatives. The profile keeps the pairs, their numbers, and two pages for the owner.

**Work stops here,** for the owner to look.

## What was checked

| Check                                                        | Result                                                                                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The whole suite, with everything that renders                | 457 quick tests and 115 rendered ones, exit code 0                                                                                                        |
| The finished production                                      | All 794 files as they were                                                                                                                                |
| The film in production, in both looks, before and after      | Same plans and surveys. 9,464 values, no difference                                                                                                       |
| Three of its final frames, before and after                  | 67.0, 66.9 and 66.8 dB, where 60 counts as the same                                                                                                       |
| The character's acting against the original                  | Every joint on every frame within 0.00001 degrees, given the original's noise. His head is within 0.04 degrees with directions that the renderer measured |
| Copies against their originals, same camera, light and pose  | 48 to 60 dB. A change of sampling noise alone gives the original 36 to 41 dB, and an exact repeat 65 to 66. Looked at one by one, at full size            |
| 61 planted mistakes, after the review, on a copy that passed | All caught. Two got through at first, and their checks are stricter now                                                                                   |

## The proofs

| Status              | Proofs                                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Passed**          | 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15                                                                                                                                                                                                                           |
| **Partly verified** | 9: a final is not yet compared with a lock (step 6). 11: no character in a film without code outside a profile yet (step 7). 13: restored from this Mac only (step 10). 14: measured with fur and large maps, and the owner has not confirmed the objectives |
| **Blocked**         | Nothing now. Step 10 needs storage apart from this Mac                                                                                                                                                                                                       |
| **Failed**          | None                                                                                                                                                                                                                                                         |

## What the fresh reviewer found

**They said it was not ready, and proof 2 failed.** I had asked for the review before running the slow proofs again. 26 of their 41 planted mistakes went unnoticed. Each defect is fixed, with a test that fails without the fix:

- **A shelf promised a fifth colour that it never had.** It says four now. The picture is the same.
- **A lamp that nobody promised was lit,** if its resource had options.
- **A film id such as `../../a/b` led out of the workspace,** where a command would have written.
- **A finished film that a profile keeps could not be verified,** and was not watched with the others.
- **A wheel that was to stop turned back** to where it began. It coasts to a stop. The machine of the showcase now stops 0.75 degrees further on.
- **A thing that rode on a follower was followed** to where it stood before that moved. It is refused.
- **The camera crashed in a scene without a solid mesh,** and did not see thin curves when it decided how far to look.
- **A control could rest in one place and start in another.** It is refused.
- **Two blinks at once rolled a lid past shut.** It stops there.
- **The page of creative values was wrong about who uses what.** It listed what things could wear. Each is built with its own options now, and asked.
- **A distance is shortened 29 times, and the page of facts said 20.** The number had come along from the first film.

One was not changed: what hangs in the night sky still leans as it did in the first film. A film can turn it, and the owner's page lists it.

**What made the gap possible:** code that runs in Blender had no tests there. An owner can now keep checks beside it, in `test/blender/`. The globes are held to real geography, joints and fur to what they say, and the character to his own proportions.

**The boundary tests then caught me too.** My first checks named the character in shared code. The run that showed it was reported as a success, because it ended in an `echo`. The log said otherwise, and I read the log.

## Speed and memory

Measured on battery, so not comparable with earlier tables. The profile keeps the full one, beside the old engine's.

| Objective                       | Measured                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| A final frame in 10 s           | 6.3 s and 2.5 s. **The close-up of fur misses it, at 12.5 s.** The old engine took 13 to 14 |
| A draft of ten seconds in 3 min | The fur close-up misses this too, at 5.3 min                                                |
| Peak memory of 8 GB             | 3.0 to 4.5 GB                                                                               |
| No growth over 300 frames       | Memory fell, and frames took as long at the end as at the start                             |
| `wf check` after an edit in 1 s | 0.5 s                                                                                       |
| A storyboard of one more word   | 16 s. Cold, 37 s                                                                            |

Memory was cut by up to 1.8 GB on the way, by working large maps out in strips. Pictures did not change.

## Health

| What             | Before step 5 | Now    |
| ---------------- | ------------- | ------ |
| Engine lines     | 7449          | 7622   |
| Extension lines  | 4674          | 5728   |
| Profile lines    | 492           | 1966   |
| Contracts        | 26            | 26     |
| Code in one film | 0             | 0      |
| `npm run check`  | 13.2 s        | 12.9 s |

- **The profile grew fourfold, because a world moved into it.** That is what a profile is for.
- **Four extensions have one user.** The new one is `pack-solar-system`. Whether it should be a pack apart from the profile is for the owner to confirm.

## Limits and debt

- **The copies are near, and not exact.** What is left is noise, mostly in fur.
- **The cottage and the village are moved, and nobody has seen them.** They build without fault, but no scene looks at them. Step 7 does.
- **The machine is small in its frame,** with much empty bench below it.
- The idle sway is as strong and as fast as before, and not the same, because Blender's own noise cannot be repeated outside it.
- Fur can be drawn by one renderer only.
- `stopping.test.ts` failed once while the machine was busy, and not since.
- Not checked: sound, movement at full speed, the preview window since step 3f, and any computer but this Mac.

## Departures from the plan

- **One of the two globes has no dress of its own.** It needs only a surface, so films use the pack's.
- **Colour maps of Earth are worked out in memory,** not kept as files.
- **The shared movements `arc`, `aside`, `flicker` and `spin` went to the pack `staging`,** not to the profile. Nothing in them belongs to one look.

## Tests removed or changed

- **None was removed.** Fixtures changed where a contract grew: an inspection also lists lamps, and a place is asked for with named settings.
- Proof 2 is stricter: it also refuses a lamp that no option ever has.
- The slow suite now runs everything called `*.slow.ts` in `test/`, not only the proofs.
- **Two boundary tests learned about checks.** A check may import what a resource of its owner may, and no more: planted imports are refused. The table of numbers covers what draws, and a check does not.
- One lint rule is off in `test/blender/`: a check needs no docstring, because its name is a sentence.
