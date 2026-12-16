---
name: wf-review
description: Review a Wonderframe episode for scientific accuracy, clarity, craft and reuse before it is called finished. Use before a final render, or when asked whether an episode is ready.
---

# Review

Run `npm run typecheck`, `npm test`, `npm run wf check <id>` and `npm run wf stills <id>`. Open every still. Then make a motion sheet from a render and look at that too, because it shows what stills miss:

```bash
ffmpeg -i out/<id>.mp4 -vf "fps=2,scale=384:-1,tile=6x10" -frames:v 1 out/<id>-sheet.png
```

For a Blender film, also compare neighbouring frames for flicker, boiling fur and popping, and view the sheet at phone size.

**Art** (a fault here blocks release, even if everything else passes)
- Does every shot pass the six tests in `docs/art-direction.md`?
- Would it sit next to a professionally produced film? Name the weakest shot and say why.
- Does the first second hold a face, a movement or a question?
- Do neighbouring shots differ in angle, size or place?
- Are captions and essentials inside `verticalFrame.safeArea`?

**Accuracy**
- Does every spoken and drawn claim match `facts.json`? Open the source for anything surprising.
- Are directions, proportions and spin right, not only the words?
- Is every simplification declared, and noted on screen where it could mislead?

**Clarity**
- Can you say what each scene teaches with the sound off?
- Does anything overlap a caption, label, heading or the frame edge at any moment?
- Do cues land on their words?

**Craft**
- Any black, empty or long frozen stretches? `ffmpeg -i out/<id>.mp4 -vf blackdetect,freezedetect=d=1.5 -f null -` lists them.
- Do all colours, type and motion come from `@wonderframe/style`?

**Reuse**
- What did this episode hard-code that the next one will want? Give it a `@resource` tag and run `npm run wf library -- --refresh` (Blender), or move it into `assets`, `stage` or `style`.

Report what you checked, what you found and what you could not judge. You cannot hear the narration: ask a person to listen.
