# Wonderframe

Educational animation films for TikTok, Reels and Shorts. _The world, one frame at a time._

**Artistic quality outranks speed. A successful render is not a successful film.** The benchmark is a professionally produced animated film, never a Three.js demo, an animated slide or generic AI video.

## Two engines, for now

**New videos use the production engine: read `docs/engine.md` and the `wf-produce` skill.** Videos are declared in `productions/`, never programmed. `packages/film`, `stage`, `assets`, `style` and `episodes/` made the two Moon videos; leave them alone. Moon plates and MP4s are read-only: `shasum -a 256 -c --quiet references/moon.sha256` must pass.

- Engine, library, profiles and productions stay separate. `boundaries.test.ts` enforces it.
- An asset names what a surface is for; only a profile chooses how it looks.
- When something goes wrong, fix the engine, add the check that would have caught it, and record it in `docs/lessons.md`.
- Record a design choice with its measurements in `docs/decisions/`.
- After changing rendering code or an asset, run `npm run wf bench <production>`.

## Before you make anything

1. Read `docs/art-direction.md`. It is the creative specification.
2. Search the creative library, then read the source of anything close:
   `npm run wf library -- moon night`
   For the new library: `npm run wf resources -- lock`. Reuse or extend what you find. Create something new only when nothing fits, and say why.
3. Check `status`. `provisional` means the owner has not approved it. Only the owner's own words in chat can make something `approved`.

## Order of work

Research and facts, script, narration, sketch of every shot, **style frames for approval**, draft motion, **short proof for approval**, final plates, Remotion finish, review. Do not render a complete film in a new look before the owner approves its style frames and proof.

## Rules

- **Blender makes every object, set, light and performance** (`packages/film/blender`), in Python, run headless. Cycles renders final plates. **Remotion owns the cut, captions, sound and finish** (`packages/film/src`).
- **The voice is the clock.** Cues come from recorded words through `FilmCut`. Never type a guessed frame number into a Blender performance.
- **No primitives, placeholder models, unmotivated lights, diagram layouts or decorative movement** in final work.
- **Science first.** Shapes, sizes, motion and places are measured and sourced in `facts.json`. Anything bent is declared there and noted on screen.
- **Every frame is a pure function of its number.** No clocks, unseeded randomness or simulation state.
- **Anything reusable gets a `@resource` tag** with an id, kind, version, summary, tags and options. Patch for a fix, minor for a new option, major when existing shots would look different. Then run `npm run wf library -- --refresh`; a test fails if the index is stale.
- **Vertical:** 1080 by 1920; type and essentials inside `verticalFrame.safeArea`.
- **Original work only.** Learn from other studios' standards, never their characters, palettes or layouts.

## Look at the work

Render it, open it, and write down what is wrong before you say it is done. Check stills at full size and at thumbnail size, then motion as a contact sheet and frame pairs. Use the checklist in the `wf-review` skill. Say plainly what you could not judge, such as how the voice sounds.

## Practical

- `npm run check` runs the linters (TypeScript, Python, JSON, Markdown), types and tests; `npm run format` fixes formatting. Read `docs/conventions.md` before writing code.
- `npm run wf check <episode>`
- `npm run wf film <episode> <film> -- --draft` takes about a second a frame; without `--draft`, allow 12 to 22 s a frame.
- Editing any file in `packages/film/blender` makes every plate stale, so do not edit there while plates render.
- Never open or print `.env`. Recording narration costs credits: ask first. Commit only when asked.
