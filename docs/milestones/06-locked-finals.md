# Step 6: the lock, the receipt and `wf explain`

**Built:** `wf lock` writes down exactly what a film is made from. `wf final` makes nothing else, and leaves a receipt with the commit beside each file. `wf frames` makes stills to compare, whatever state the film is in. `wf explain` lists every value, thing, default, rule and skill that a film is made with, and where each comes from. `docs/decisions/014-finals-are-locked.md` has the reasons and the alternatives.

The creative rules of each film and profile moved from `CLAUDE.md` to `RULES.md`, which only `wf explain` lists. A profile's skills moved out of `.claude/` for the same reason.

**Work stops here,** for the owner to say whether step 7 may begin.

## What was checked

| Check                                                   | Result                                                                                                                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| The whole suite, with everything that renders           | 560 quick tests and 125 rendered ones, exit code 0                                                                                             |
| The finished production                                 | All 794 files as they were                                                                                                                     |
| The film in production, in both looks, before and after | Same plans and surveys. 9,464 values, no difference                                                                                            |
| Three of its final frames, before and after             | 67.0, 66.9 and 66.8 dB, where 60 counts as the same. Looked at at full size                                                                    |
| Its lock, after the last edit                           | Only the renderer's edited file and the compositor's shorter list of files differed. No plan, look or word. Locking again said nothing changed |
| 75 planted mistakes, on a copy that passed untouched    | All caught in the end. 32 got through at first, 5 of them the reviewer's, and each has a test now                                              |
| Fresh agents, one per film folder and one at the root   | Each stated the right rules and prohibitions, and none mixed the two films. See the limits: these were subagents, not new Claude sessions      |

## The proofs

| Status              | Proofs                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Passed**          | 1, 2, 3, 4, 5, 6, 7 and 10 (both with locks now), 8, 9 (also: a final is compared with its lock, and an edit during a render publishes nothing), 12, 15, and the new 16: only what is locked and committed becomes a final |
| **Partly verified** | 11: no character in a film without code outside a profile yet (step 7). 13: restored from this Mac only (step 10). 14: the owner has not confirmed the objectives.                                                         |
| **Blocked**         | Nothing now. Step 10 needs storage apart from this Mac                                                                                                                                                                     |
| **Failed**          | None                                                                                                                                                                                                                       |

## What the fresh reviewer found

**They said it was not ready.** Each defect is fixed, with a test that fails without the fix:

- **An import with a comment inside it was not followed,** so a skin could change a picture and the lock said nothing. Comments are removed first now, and `require` and `new URL(…, import.meta.url)` are followed too.
- **In a Git worktree, the engine came from the other checkout,** and the receipt named a commit that does not make the film. `wf lock` and `wf final` refuse now when any package of ours would be loaded from outside the repository.
- **A film whose pictures are linked to be served could never be a final.** A link changed the time that the check compared. It compares when a file was written now, and which file it is.
- **A typeface in a nested `node_modules` crashed** `wf final` and `wf frames`. Only our own files are checked that way; others are known by hash and version.
- **A receipt could name a commit without the film,** where Git was told to ignore its shots. A file that Git ignores in a folder the film is worked out from is refused now.
- **Two files that changed places were not noticed.** Which file plays which part is in the hash now.
- **Every edit to the compositor's preview stopped every final.** Only the half that shapes a final is hashed now. Two lists name the rest, and a test fails when a new file is on neither.
- Smaller: messages name a profile's own film the way `wf` does; a lock that cannot be read is replaced, and said so; `wf frames` keeps each set apart, and still works when the film cannot be checked; a resource that only another's code uses is held to its owner's version.

**Two were kept, as written limits:** any commit during a long render discards it, and a change to any part of the type refuses, also one that leaves frames the same.

**The fixes were checked again by the same reviewer,** by experiment. All eight held. They found three more, now fixed and tested: `wf explain` crashed on a lock that cannot be read; a link to a package that is gone crashed `wf lock`; and an edit undone by renaming files, with the time put back, was not noticed.

**One was kept:** every file of the renderer's own half is hashed, as the plan says, so a comment in a file that only measures speed stops its films too. One of the files they took for the preview's alone is used to draw.

**A test failed once in the full run** and not in 10 repeats. It waited for a file and accepted it before anything was written in it. It waits for what is in it now, and the lesson is in `docs/lessons.md`.

## Reproduction

**Passed.** A clean clone of the commit, installed with `npm ci --offline`:

- `wf lock` on the film in production said nothing changed since it was last locked: every hash is the same.
- Three stills drawn there with an empty cache came out at 67.0, 66.9 and 66.9 dB against the reference, where 60 counts as the same. They look the same at full size.
- `wf frames` named no reason they could not be finals.

**One thing a clean install lacks:** the browser that Remotion draws with lives in the compositor's own `node_modules`, outside the lockfile. I copied this Mac's into the clone rather than let Remotion download it. A new computer has to get it once.

## Speed

| What                                          | Measured                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `wf lock`, `wf explain`, `wf check` on a film | 0.84 s each, start included                                               |
| What a final checks before and after drawing  | The same work as `wf lock`, twice                                         |
| Drawing                                       | Unchanged: no code that draws was edited, so `wf bench` was not run again |

## Health

| What             | Before step 6 | Now    |
| ---------------- | ------------- | ------ |
| Engine lines     | 7622          | 8636   |
| Extension lines  | 5728          | 5999   |
| Profile lines    | 1966          | 1966   |
| Contracts        | 26            | 27     |
| Code in one film | 0             | 0      |
| `npm run check`  | 12.9 s        | 15.2 s |

- **The engine grew by a thousand lines:** the lock, its state, the commit check, the receipt and `wf explain`.
- **Five extensions have one user.** New on the list is the workflow, which only one film chose so far.

## Limits and debt

- **The agent check used subagents, not new Claude sessions.** The command-line `claude` here is not signed in, and I cannot sign it in.
- **A final needs everything in the packages it uses to be committed,** also what this film does not use.
- **A letter missing from the chosen typeface falls back to another font of the computer,** which is not hashed.
- **Code that builds a module's name while it runs** would escape the import follower. Nothing of ours does.
- **The lock of the film in production records values that nobody has approved.** It is a record, not an approval: its look, and which values are the profile's, wait for the owner.
- Not checked: a whole final film (none was rendered), sound, and any computer but this Mac.

## Departures from the plan

- **`wf frames` makes stills to compare,** and `wf final --frames` makes stills that are finals, with receipts. The plan had only the first.
- **A compositor gets less of the profile:** type, colours, format and volume, so that a skin cannot lean on anything that a lock does not cover.

## Tests removed or changed

- **None was removed.** Calls to `film('draft')` became `draft()`, and one test of the style that a compositor gets expects the narrower style.
- A renderer test that named its own source file now names a small folder in its copy, because where that half is became a setting.
