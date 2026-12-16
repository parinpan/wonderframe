---
name: wf-film
description: Turn approved style frames into an animated Wonderframe film - performances and cameras in Blender, cut, captions and finish in Remotion. Use when animating, timing, rendering or re-cutting a vertical film.
---

# Make the film

**Input:** approved style frames and recorded narration. **Output:** `out/<episode>-<film>.mp4`.

1. Write the cut in `episodes/<episode>/<film>.ts` as a `FilmDefinition`, like `episodes/moon-same-side/proof.ts`. Cues name spoken words; `FilmCut` turns them into frames. Export it from the episode's `index.ts` and add it to `films` in `studio/src/root.tsx`.
2. For each shot, add `act_<name>(scene, frames, cues)` and list it in the module's `SHOTS`. Key every frame, from -1 to one past the end, so motion blur is right at the edges.
3. Build performances from `kit/motion.py` and the `performance.*` resources: `alive`, then the intention, then the reaction.
4. Run `npm run wf film <episode> <film> -- --draft`. Make a contact sheet, fix the acting and staging, and repeat until it works silent.
5. Only then run it without `--draft`, in the background. It resumes if interrupted.
6. Finish with the `wf-review` skill.

**Rules**
- One camera move per shot, with a reason. Vary angle and size across cuts.
- Use `cruise` for anything the viewer must count, `snap` for creatures, `settle` for cameras.
- Never edit `packages/film/blender` during a render: every plate goes stale.

**Done when** the review passes on moving pictures, not stills alone.
