---
name: wf-review
description: Review a Wonderframe production before it is called finished - technical soundness, the project's own requirements, its profile's standards, and whether anything leaked between layers. Use before a final render, or when asked whether a production is ready.
---

# Review a production

Judge it by its own standards. Read the project's `CLAUDE.md` and its profile's `CLAUDE.md`, and apply the review lists of the workflow and profile it names. Do not apply another production's.

**Sound**
- `npm run check` and `npm run wf survey <id>` pass.
- Every finding silenced with `allow` still has a true reason.
- Watch the draft. No black, empty or frozen stretches, flicker or popping that nobody intended.
- Nothing overlaps a caption, label or the frame edge at any moment. Cues land on their words.

**Right for this project**
- Does it do what the project's purpose says? Name the weakest shot and say why.
- Does it meet each requirement in the project's `CLAUDE.md`?
- Does it meet the profile's own tests, at full size and at thumbnail size?

**Clean**
- What did this production put into shared folders? Would a film about something else, in another style, still want it?
- What will a second project need? Note it. Promote it when that project exists.

Say what you checked, what you found and what you could not judge. You cannot hear sound: ask a person to listen.
