# Step 9: a record of the finished film, and the documents brought up to date

**Built:** a finished project's `project.json` is now a record: what it was, which engine made it, and where each of its films was declared. The finished film has one, and how its two films were declared is saved beside it as JSON, exactly as its old code exports it. `wf explain` reads the record, `wf verify` checks it with every protected file, and every other command refuses. The shared documents were brought up to date, decision 5 says what was reversed since, and there are two roadmaps. Decision 17 explains the record.

**Work stops here,** for the owner to say whether step 10 may begin.

## The record

- **`FinishedSchema`,** in the core, beside `ProjectSchema`, and not a variant of it: a finished film chooses nothing, so every choice would be empty or untrue.
- **Whether a project is finished is still decided by its protected list.** The record must agree: each film's file must be among the protected ones, and each file it points to must exist inside the project. The architecture test requires a readable record of every finished project, and a record with no protected list makes a project neither living nor finished, which it refuses.
- **The declarations are data, unchanged.** Both were already plain objects. They were written out by the old code itself, and the project's own test compares the JSON with what that code exports, value for value, until the code is removed in step 10.
- **What a record points to stays in its project, and has a checksum in the record.** Those files are not among the protected ones, whose list may never be edited, so the record guards them as `protected.json` guards that list.
- **The record is checked without the films.** `recordProblems()` needs only the protected list's names, so the architecture test checks every finished record on any checkout. `wf verify` checks it with every protected file.
- **Nothing protected was edited.** The record and the JSON are new files beside the old ones.

```
$ npm run wf explain <finished film>
<id>: <summary>
Finished: nothing is made from it again. wf verify <id> checks its 794 protected files.

Made with <the engine>.
  Git tag <tag>
  archive <folder> (here)

Films: each with its file, and where it was declared
Kept: narration, facts, direction
Its own names: …
```

## The documents

| Where                     | What changed                                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decision 5                | A table of the four choices it made that were reversed since, each with what replaced it, why, and the decision that did it                                     |
| Decision 6                | Its last lines said that nothing trims the cache and that finals cannot check their lock yet. Both exist now                                                    |
| `docs/architecture.md`    | The finished record, in how a command runs and in the table of rules. "Every profile is complete" said the opposite of the rule since decision 12, and is fixed |
| `docs/engine.md`          | How a finished film is recorded, explained and verified                                                                                                         |
| `docs/getting-started.md` | The message a finished film gives, and what to run instead                                                                                                      |
| `docs/performance.md`     | The gallery's and the trim's measurements from step 8                                                                                                           |
| `docs/conventions.md`     | "No abstraction without a second user" now has the root's exception: unless the owner asked for the proof                                                       |
| `wf-review`               | Said to move something up only when a second film needs it, which decision 12 replaced. It now asks who could use each part                                     |
| The finished film's notes | Point at `wf explain`, and at where its library went, instead of saying it is still to be moved                                                                 |

Read and found right: the root `CLAUDE.md`, each layer's `CLAUDE.md`, `wf-develop`, `wf-produce` and `wf-onboard`.

## The roadmaps

- **`docs/roadmap.md`,** naming no film or look: speed (each objective missed, with its measurement), the five approval stops the owner chose, the one local review page, sound, and smaller things that wait. Nothing in it is built.
- **The look's own roadmap,** in its `docs/`: its character's acting, puppet likenesses of real people, its voice, and scenes proposed for the owner to choose. The rules about real people stay in the root `CLAUDE.md` and are only summarised there.

## What was checked

| Check                                             | Result                                                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| The whole suite, before the review                | 586 quick tests and 130 rendered ones, exit code 0. A first attempt stopped at lint, on a nested conditional                                          |
| The whole suite, after the fixes                  | 587 quick tests and 130 rendered ones, exit code 0                                                                                                    |
| The finished production                           | All 794 files as they were                                                                                                                            |
| Its saved declarations against its old code       | Equal, both films                                                                                                                                     |
| `wf verify` and `wf explain` on it                | Pass, and print the record                                                                                                                            |
| Every other command on it                         | Refused, each one `wf` lists, on an invented finished film                                                                                            |
| The film in production, in both looks             | Same plans and surveys. 9,464 values, no difference                                                                                                   |
| Three of its final frames                         | 67.0, 66.9 and 66.8 dB, where 60 counts as the same. Their 3D layers came from the cache, as nothing that draws them changed; the rest was made again |
| Its lock                                          | Holds                                                                                                                                                 |
| Planted mistakes, on a copy that passed untouched | 19, all caught: 12 before the review, 5 for its fixes, and the reviewer's own 2 again                                                                 |

## Planted mistakes

| Mistake                                                         | Caught by                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A film's file that is not protected is accepted                 | The finished-project test                                                |
| A missing declaration is accepted                               | The same                                                                 |
| A declaration or kept file outside the project is accepted      | The same                                                                 |
| A record that names another project is accepted                 | The same                                                                 |
| `wf verify` ignores a record that cannot be read                | The same                                                                 |
| A finished film can be drafted                                  | The commands test, and the finished-project test                         |
| `wf explain` refuses a finished film                            | The finished-project test                                                |
| A record is read as a living film's choices                     | The architecture test                                                    |
| The real record cannot be read                                  | The architecture test                                                    |
| The real record is not marked finished                          | The architecture test                                                    |
| A record whose protected list is gone                           | The architecture test                                                    |
| A file it points to has changed, or has no checksum             | The finished-project test                                                |
| A checksum that nothing points to                               | The same                                                                 |
| A file whose name begins with two dots is taken for outside     | The same                                                                 |
| The real record's kept file changed                             | The architecture test, without the films                                 |
| The real record loses a kept file, or names an unprotected film | The architecture test. **Both passed `npm run check` before the review** |
| A saved declaration differs from what the old code exports      | The project's own test                                                   |

## The review

A fresh reviewer read the change and planted its own mistakes in a copy. What it found, and what became of it:

| Finding                                                                                                                                                       | Now                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Most of what a record promises was checked only by `wf verify`, which needs the films, so `npm run check` let a lost kept file or an unprotected film through | Fixed. The architecture test checks the whole record without the films |
| Once the old code is gone, a saved declaration could be edited unnoticed; decision 17 called it read-only, which Git does not keep                            | Fixed. Checksums in the record, and decision 17 corrected              |
| The reversals are in decision 5, where the plan said 6                                                                                                        | Kept, and stated below                                                 |
| `projects/CLAUDE.md` said only that `project.json` makes every choice                                                                                         | Fixed                                                                  |
| The roadmap said a film cannot set its own longest length. It can                                                                                             | Fixed                                                                  |
| The engine guide's table left out three fields                                                                                                                | Fixed                                                                  |
| A name in `package.json` would be dropped from the ban while the record exists                                                                                | Fixed: both are kept                                                   |
| The test made a folder beside its own temporary one                                                                                                           | Fixed                                                                  |
| A file named like `..notes` was taken for one outside the project                                                                                             | Fixed. Links inside the project are still followed, not resolved       |
| `wf explain` of a finished film ignores `--profile` and search words                                                                                          | Not fixed: there is nothing for them to narrow                         |
| The old project's own Remotion Studio script still opens its films                                                                                            | Not fixed: it goes with the old engine in step 10                      |

## The proofs

| Status              | Proofs                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Passed**          | 1 to 12, 15 and 16                                                                                                            |
| **Partly verified** | 13: restored from this Mac only, as storage apart from it is needed (step 10). 14: the owner has not confirmed the objectives |
| **Blocked**         | Nothing now. Step 10 needs storage apart from this Mac                                                                        |
| **Failed**          | None                                                                                                                          |

## Departures from the plan

- **The plan said decision 6 would say what is reversed.** Decision 6 is the cache. The four choices were made in decision 5, so the table is there, and decision 6 got its own corrections. The plan probably meant 5; the owner may say otherwise.
- **The record names the files it keeps, with checksums of them and of the declarations,** which the plan did not ask for. Without them, nothing a command reads would say where the words of the film are.

## Tests removed or changed

- None removed.
- The architecture test "every profile states everything itself" is now "is valid by itself, inheriting from no other". It checks the same thing; the old name said what decision 12 reversed.
- The architecture test on finished work now also requires each finished record to be readable and true, checked without the films.
- `test/repository.ts` does not count a finished project as living, and keeps its names from both its record and its `package.json` while both exist.

## Health

The engine grew by 178 lines, for the record's schema, its checks and `wf explain` of it. `npm run check` took 15.5 s against 15.0 s, which is within its usual spread. Five extensions still have one user each, as before.

## Limits and debt

- **`project.json` is guarded by Git alone.** Whoever edits a file it points to can edit its checksum as well, as with the protected list, and Git shows both.
- **After step 10 the declarations cannot be exported again.** Their test goes with the old code, and the JSON becomes the only copy.
- **Nothing new was drawn or heard,** beyond three stills to show the film in production unchanged. The roadmaps list what only a person can judge.
