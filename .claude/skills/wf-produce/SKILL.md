---
name: wf-produce
description: Make or change a Wonderframe video with the production engine - declare shots, words and facts in productions/, storyboard, check, draft and review. Use for every new video, and for new library assets or profiles.
---

# Produce a video

Read `docs/engine.md` first. `productions/padlock` is the model to copy.

1. **Facts** in `facts.json`, each with a source you opened. Declare everything the picture bends.
2. **Words** in `words/en.json`. Mark the word each movement should land on: `The wrong {push}key pushes`.
3. **Library:** `npm run wf resources -- <terms>`. Extend before you add. A missing movement is a new control on an asset, never code in a production.
4. **Shots** in `production.ts`. One idea each. Change angle or size between shots. Show failure as well as success.
5. `npm run wf board <id>` and look at it. Fix staging here, where it costs seconds.
6. `npm run wf frames <id> --frames=...` for a few full-quality stills. Open them at full size.
7. `npm run wf draft <id>`, then make a contact sheet and look at the motion.
8. **Muted test:** give a fresh agent frames without words and ask what they explain. Fix what it misreads, and report its answer as given.
9. Show the owner. Never render a final or record narration before they approve.

Silence a check only with `allow` and a true reason. A subject is usually hidden because attention stayed on it too long.

Finish with `npm run typecheck`, `npm test`, `npm run wf bench <id>`, a line in `docs/lessons.md` for each mistake, and the Moon checksum check in `CLAUDE.md`.
