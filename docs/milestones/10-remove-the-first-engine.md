# Step 10: the first engine removed

**Done:** the engine that made the first films is gone from the repository, with its Studio, its assets, its tests and the npm packages only it used. Every file it delivered stays where it was. The finished film's record, its declarations as JSON and `wf verify` take its place.

This is the last step of the plan.

## The three conditions

| Condition                                           | How it was met                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A copy on independent storage passes every checksum | The archive, 1.7 GB, was copied to a network share on another computer, and every SHA-512 checksum of it matched. It matched again after the owner mounted the share anew, at 92 MB/s, so it was read from the server and not from this computer's memory                                                                               |
| A full restore works from that copy                 | Restored with the network blocked, and this repository and the local archive unreadable: every protected file matched, the first engine's 41 tests passed and its types were clean, a still of each film was byte for byte the same as one made that day, and a final Blender frame was 66.6 dB from its plate. Step 2's marks, all met |
| The owner says yes, after seeing the list           | The list went to the owner before anything was deleted, and they agreed in chat                                                                                                                                                                                                                                                         |

## What went

- 100 files from Git, and about 1.8 GB on disk: the engine, its Studio, its installed packages, its tests and its configuration. Every one has a copy in Git history or in the archive, and the files that Git did not hold were compared with the archive's copies first.
- 23 entries of `package-lock.json`: the project itself, five packages only it used, and 17 they brought. Nothing was downloaded.
- The architecture test's one named exemption. The rule it excused, that a project holds no code and no package, now applies to every project, and is tested against an invented engine put in four places.

## What stayed

All 794 protected files, at the same paths, and the rule that keeps the plates out of Git.

**One file on the list was kept:** the finished film's `biome.json`. Without it, `npm run format` reached the film's folder and rewrote two files the record keeps. The protected files were safe, being read-only, and the record's checksums named both changes at once. Both were restored from Git. The architecture test now runs Biome on every finished project and requires it to check nothing there, whatever any setting says, and requires every protected file Git does not hold to be ignored by it on purpose, as the plates are.

## What was checked

| Check                                             | Result                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| The finished production, after every change       | All 794 files as they were                                                                       |
| `wf verify` and `wf explain` of it                | Pass, and the record says the engine is gone and where it is kept                                |
| The film in production, in both looks             | Same plans and surveys. 9,464 values, no difference. Its survey is all clear, and its lock holds |
| The whole suite, with the proofs that render      | 559 and 130 tests passed, before the review and after its fixes                                  |
| Planted mistakes, on a copy that passed untouched | 10, all caught: 6 before the review, 4 for its fixes                                             |

## Planted mistakes

| Mistake                                           | Caught by                           |
| ------------------------------------------------- | ----------------------------------- |
| The finished film's `biome.json` deleted          | The architecture test               |
| Its formatter turned back on                      | The same                            |
| A package brought back into the finished film     | The same                            |
| An engine brought back into it                    | The same                            |
| A file it keeps changed, as a formatter would     | The same, by the record's checksums |
| Its direction changed the same way                | The same                            |
| A root setting turns the formatter back on for it | The same, by running Biome          |
| Its `biome.json` deleted                          | The same                            |
| A `package.json` deep inside a project            | The same                            |
| Its plates no longer kept out of Git              | The same                            |

## The review

A fresh reviewer found nothing that blocked the commit, checked that none of the 794 files and nothing still in use was removed, and found these:

| Finding                                                                                                                   | Now                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The finished film's Biome setting inherited the root's, so one root setting could turn the formatter back on there unseen | Fixed. It inherits nothing, and the test runs Biome itself                                                   |
| A `package.json` below a project's top folder was not looked for                                                          | Fixed                                                                                                        |
| Nothing tested that the plates stay out of Git                                                                            | Fixed, for every protected file Git does not hold                                                            |
| The removal record still counted `biome.json` as deleted, and 101 files                                                   | Fixed: 100                                                                                                   |
| Four places still spoke of the old engine as present, or of code that can no longer run                                   | Fixed, and that code removed                                                                                 |
| Proof 13 was called permanent, in `test/proofs/`, which it is not                                                         | The document says what it is                                                                                 |
| An engine put inside a film's own `resources/` or `code/` folder is not told apart from a film's own code                 | Not fixed. It is older than this step, and a path cannot tell them apart. Any package it needs is now caught |

## The proofs

| Status              | Proofs                                                                       |
| ------------------- | ---------------------------------------------------------------------------- |
| **Passed**          | 1 to 13, 15 and 16. 13 is now restored from storage apart from this computer |
| **Partly verified** | 14: the owner has not confirmed the objectives                               |
| **Blocked**         | None                                                                         |
| **Failed**          | None                                                                         |

## Departures from the plan

- **The finished film keeps its `biome.json`,** which was on the list. Keeping it is the safe direction, and it is what keeps the formatter away.
- **The independent storage is a network share,** not a drive. It is on another computer, and the copy was read back from it after mounting it again.

## Tests removed or changed

- **Removed, with the code they tested:** the six test files of the first engine, 28 tests, and the test that compared the saved declarations with it. The record's checksums now guard those declarations.
- **Changed:** the architecture test on code in films lost its exemption, plants an invented engine instead of a copy of the old one, and looks for a `package.json` at any depth. The test on finished work also requires Biome to check nothing there, and Git to ignore every protected file it does not hold. `test/repository.ts` no longer reads a finished project as a package.

## Health

Same as step 9, apart from the checks: 15.0 s, against 15.5 s. The engine and extensions are measured, not the film that was removed, so their size is unchanged.

## Limits and debt

- **The archive is in two places, both reachable from this computer.** One is on this disk, the other on a share in the same building. Neither is off site.
- **The share's copy has a `._` file beside each file,** where macOS keeps extended attributes on a network share. They are not part of the archive and the checksums ignore them, but a strict BagIt check would call them extra files.
- **The JSON is the only working copy of how the films were declared.** Git history and the archive hold the code that made it.
- **A cache test that kills processes failed once** while the computer was busy, and passed five times alone and in every full run. It expects a child process to make a file within 400 ms. Nothing in the cache changed in this step.
