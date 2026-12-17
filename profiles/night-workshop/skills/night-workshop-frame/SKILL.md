---

name: night-workshop-frame
description: Design and judge frames in the Night Workshop look - composition, light, surface, colour, character expression. Use only for projects whose project.json chooses the night-workshop profile.
---

# Art-direct a Night Workshop frame

**Input:** one line of script. **Output:** a full-quality style frame the owner can approve.

1. Read `docs/art-direction.md` in this profile. Run `npm run wf resources <project>` and reuse what fits.
2. Write one sentence each for: what the viewer should feel, the single thing they should look at, where the light comes from, and the physical metaphor for the idea.
3. Declare the shot. New objects go in the project's assets, new surfaces in this profile's `profile.json`.
4. Render with `npm run wf frames`. Open the image. Write down every fault you see, worst first. Fix and repeat. Expect at least three rounds.
5. Judge it at full size and at 200 pixels wide.

**Common faults:** black shadows with no rim; the subject hidden behind a prop; every surface equally sharp; texture that shouts; mirrored or misaligned maps; essentials outside the safe area; a character whose pose says nothing; a highlight in the wrong place in the eyes.

**Done when** it passes the six tests in the art direction and you would defend it next to a professional film. Then show the owner and stop. Do not animate a new look before they approve it.
