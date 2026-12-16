---
name: wf-artdirect
description: Design and judge Wonderframe style frames - composition, light, surface, colour, character expression. Use before animating any new film, shot or look, when asked to improve visual quality, or when a frame feels like a demo, a diagram or a placeholder.
---

# Art-direct a frame

**Input:** one line of script and its facts. **Output:** a full-quality style frame the owner can approve.

1. Read `docs/art-direction.md`. Run `npm run wf library -- <subject> <mood>` and reuse what fits.
2. Write one sentence each for: what the viewer should feel, the single thing they should look at, where the light comes from, and the physical metaphor for the idea.
3. Build the set-up as a function in `packages/film/blender/shots/<module>.py` that returns its actors and camera. Put new objects in `assets/`, surfaces in `kit/`, and tag them with `@resource`.
4. Render at low samples. Open the image. Write down every fault you see, worst first. Fix and repeat. Expect at least three rounds.
5. Judge it at full size and at 200 pixels wide.

**Common faults:** black shadows with no rim; the subject hidden behind a prop; every surface equally sharp; texture that shouts; mirrored or misaligned maps; essentials outside the safe area; a character whose pose says nothing; a highlight in the wrong place in the eyes.

**Done when** it passes the six tests in the art direction and you would defend it next to a professional film. Then show the owner and stop. Do not animate a new look before they approve it.
