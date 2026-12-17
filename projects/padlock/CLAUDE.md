# Padlock

How a key opens a lock, in about 18 seconds. The first film made with this engine.

- **Status:** shown to the owner, who has not given a verdict. Do not render a final or start follow-up work before they do.
- **Choices:** in `project.json`. The profile is Night Workshop, so its `CLAUDE.md` applies. No voice is chosen; timing is estimated.
- **Workflow:** `extensions/workflow-explainer`, with facts from `extensions/review-facts`.
- **Facts:** the two patents in `facts.json` were read only as search extracts. Open both in full before publishing.
- The lock model refuses any pose a real lock could not take, so no shot can open it with the wrong key. Keep that.
- Nothing on screen yet says that the blocked barrel rocks further than a real one would.

## Lessons

- The wrong and right keys first looked like one key tried twice, so their heads now differ. The muted test found it.
- The pins are the subject only while the front is open. Attention left on them too long is what `subject-hidden` usually means here.

`npm run wf bench padlock` compares with `benchmarks/baseline.json`.
