---
name: wf-develop
description: Change Wonderframe itself - the engine, an extension, a profile's code or a contract. The loop every change follows, the questions to ask of it, and the report it ends with. Use before editing engine/, extensions/ or profiles/ code, or adding a verb, kind of layer, renderer or pack.
---

# Change the framework

To make or edit a film, use `wf-produce` instead. Most films need none of this.

## The loop

| | Do | Leave behind |
| --- | --- | --- |
| A | **Understand** the code, its limits and past decisions (`docs/decisions/`). Find the cause, and the layer that should own the fix | The problem in one sentence |
| B | **Research** what the tools already do, then libraries, then our own code | What was considered, and why not |
| C | **Plan** the smallest whole change, its risks and its pass marks. Measure first | Baseline numbers |
| D | **Implement** in small, separate changes. No unrelated rewrites | Commits that stand alone |
| E | **Verify.** `npm run check:full`, before the review and after it. Code that runs in Blender has checks there, in its owner's `test/blender/`. Try failures and bad input. Open real frames at full size | Real output, and planted mistakes that were caught |
| F | **Challenge** it with the questions below. A fresh reviewer, who has not seen your reasoning, does this once | What was found |
| G | **Correct** the cause, and verify again. Never pass a failed mandatory mark | The fix, or the exact blocker with evidence |
| H | **Consolidate** documents, contracts, skills, decisions and lessons, in the layer they belong to | One coherent commit |

Do not go round again when the evidence is in. Build, and move on.

## The questions

- Did I solve the cause, or hide it?
- Did I add hidden coupling, or an assumption from one film?
- Can another profile use or replace this? Can it be removed without breaking anything unrelated?
- Could it be simpler? Does something here, or a library, already do it?
- What does it cost in time and memory? Will it hold with thousands of assets and films?
- Is it easier to use than before?
- Would the tests notice a realistic mistake?
- **Did one film's oddity move into shared code to make that film look clean?** That lowers the film's line count and is still wrong.

## Never

- Lock a film again to silence a difference. First compare `wf frames` from before and after the change, and raise the version of whatever changed. A film the owner approved needs their yes.
- Put a bare number in what makes pictures. Technical and tuning numbers go in the extension's table with a reason. One that a viewer could call a choice belongs to the film, the look or the resource.
- Weaken a test, a limit or a benchmark to pass. Every test removed and every limit changed is listed in the report, with its reason.
- Trust the exit code of a command whose output goes through a pipe: it is the code of `tail`. Write the output to a file, and read how many tests passed and failed before you commit or report.
- Call something done because it compiles, renders or passes. Look at the frames.
- Add a package without asking the owner.
- Run `wf final` to try something out. Use an invented project, or `wf frames`.

## The report

Keep it short, in `docs/milestones/`, and give it to the owner. A film's own numbers stay with that film.

What was built and why. What else was considered. Tests and their real results. Speed before and after. Limits and debt. Departures from the plan. Then a status for every proof:

- **passed**: everything it asks was checked
- **partly verified**: say what is missing
- **deferred**: say until when
- **blocked**: say by what, and what was tried
- **failed**

Only *passed* counts as success. Then run `npm run health` and add its line to `docs/health.md`.
