---
name: wf-script
description: Write or edit narration for a Wonderframe episode, including the cue markers that drive animation. Use when drafting a script, fixing one that runs long, or moving cues.
---

# Write the script

> **Vertical films** must earn attention in the first second: open on something the viewer can see or do now, and cut every word the picture already says.

**Input:** `facts.json`. **Output:** the `narration` fields in `episodes/<id>/episode.ts`.

1. Shape: something familiar, the wrong explanation, the right one, why it is true, the name for it.
2. Write for the ear. Short sentences, one idea each, plain words. Name a technical term after the viewer understands the idea, not before.
3. Budget about 2 words per second, minus lead-ins and tails. A 30-second episode holds roughly 50 words. Voices differ: the first take of the first episode ran 16% over.
4. Put `{cue}` directly before the word that should trigger something: `it {depart}turns once`. Names are lowercase with hyphens and unique within a scene. `templateCues` in `packages/stage/src/episode.ts` lists the cues each template needs.
5. Run `npm run wf narrate <id> -- --provider=estimate`, then `npm run wf check <id>`.

Rules
- Every claim must match a fact. Keep honest qualifiers such as "almost" and "about".
- Moving a cue is free. Changing words re-records that scene and its neighbours, which costs ElevenLabs credits, so settle the text on estimated timing first.
- Spell numbers as they should be spoken.

**Done when** the check passes with time to spare and the script reads well aloud.
