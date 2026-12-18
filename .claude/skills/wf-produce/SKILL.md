---
name: wf-produce
description: Make or change a Wonderframe production with the wf command - set up a project, declare shots and words, storyboard, check, draft. Use for any work in projects/ that renders a video, whatever its subject or style.
---

# Make a production

This covers the engine only. **What to make and what counts as good come from the project and its profile**, so read these first:

1. `projects/<id>/CLAUDE.md`, for its status and prohibitions.
2. `npm run wf explain <id>`, and every rule and skill that it lists. No others apply. `-- <terms>` narrows it: `-- captions`.
3. `docs/engine.md` for the vocabulary.

For a new project, ask the owner for the purpose, the profile and the format. Never reuse the last project's by habit.

## Steps

1. Words in `words/<language>.json`. Mark the word each movement should land on: `Lift the {lid}lid`.
2. `npm run wf resources <id> -- <terms>`: what can these assets already do? A missing movement is a new control on an asset, never code in a production.
   `npm run wf gallery <id> -- framing=<name> light=<name>` draws each of them alone, on one page.
3. Shots in `production.json`. Run `npm run wf check <id>` after every edit: it finds wrong names and timing in under a second, and tells the editor which names exist.
   Or keep `npm run wf preview <id>` open: it follows every edit, draws in the background, and marks each picture that is not the film's own yet.
4. `npm run wf board <id>`, and look at it. Fix staging here, where it costs seconds.
5. `npm run wf frames <id> -- --frames=...` for a few full-quality stills. Open them at full size.
6. `npm run wf draft <id>`. Look at the motion, not only at stills.
7. Show the owner. Never record a voice or render a final before they approve.
8. Once they have: `npm run wf lock <id>` writes down what the film is made from. Ask before committing it, then `npm run wf final <id>`, which refuses anything that is not locked and committed. `-- --frames=...` delivers stills. A receipt beside each file names the commit. Locking a film again after the owner approved it needs their yes.

Silence a check only with `allow` and a true reason.

When the disk fills, `npm run wf cache -- --keep=20GB` drops the pictures used longest ago. Stills and saved shots stay.

Finish with `npm run check` and, if rendering code or an asset changed, `npm run wf bench <id>`. Record mistakes where they belong: `docs/lessons.md` if any film could have made them, otherwise with the project, profile or extension.
