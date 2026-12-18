---
name: wf-review
description: Review a Wonderframe production before it is called finished - technical soundness, the project's own requirements, its profile's standards, and whether anything leaked between layers. Use before a final render, or when asked whether a production is ready.
---

# Review a production

Judge it by its own standards. Read the project's `CLAUDE.md`, run `npm run wf explain <id>`, and apply the rules, workflow and review lists that it lists. Do not apply another production's.

**Sound**
- `npm run check` and `npm run wf survey <id>` pass.
- `npm run wf explain <id> -- lock` says that the lock holds, or why not.
- Every finding silenced with `allow` still has a true reason.
- Watch the draft. No black, empty or frozen stretches, flicker or popping that nobody intended.
- Nothing overlaps a caption, label or the frame edge at any moment. Cues land on their words.

**Right for this project**
- Does it do what the project's purpose says? Name the weakest shot and say why.
- Does it meet each requirement in the project's `RULES.md`?
- Does it meet the profile's own tests, at full size and at thumbnail size?

**Clean**
- What did this production put into shared folders? Would a film about something else, in another style, still want it?
- Did it keep something in the film that any film in this look, or any look, could use? Ask "Who owns what" in `docs/architecture.md` of each part, and move it with `wf-onboard`. Which film it was made for does not matter.

Say what you checked, what you found and what you could not judge. You cannot hear sound: ask a person to listen.
