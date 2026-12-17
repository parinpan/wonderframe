# Getting started

## You need

- macOS, Linux or Windows with Node 24 or newer, and ffmpeg for the review commands. Only macOS has been tested.
- Blender 5.3, but only to build or change models. Built GLBs are kept in the project.
- An ElevenLabs key, but only to record new narration.

## Set up

```bash
npm install
```

```bash
cp .env.example .env
```

Fill in `.env` if you will record narration. Set `BLENDER_PATH` if Blender is not at `/Applications/Blender.app`. The first render downloads Remotion's headless browser.

## Daily commands

| Command                                          | What it does                                                     |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| `npm run studio`                                 | Preview and scrub episodes in the browser                        |
| `npm run wf assets`                              | Rebuild every model in Blender, check it and update the registry |
| `npm run wf assets -- --inspect-only`            | Check models without Blender                                     |
| `npm run wf narrate <id> -- --provider=estimate` | Silent, free timing for layout work                              |
| `npm run wf narrate <id>`                        | Record with ElevenLabs; unchanged scenes are reused              |
| `npm run wf check <id>`                          | Prove facts, cues, timing and assets                             |
| `npm run wf stills <id>`                         | Render review frames to `out/stills/<id>/`                       |
| `npm run wf render <id>`                         | Check, then render `out/<id>.mp4`                                |
| `npm run check`                                  | Lint, type-check and test everything                             |

Switching between `estimate` and ElevenLabs replaces `narration.json`, so going back to ElevenLabs records every scene again and spends credits. Keep a copy if you need both.

## When something fails

- **"narration overruns the episode"**: shorten the script or raise `durationSeconds`. Speech is never cut off.
- **"narration is out of date"**: the script changed after recording. Run `wf narrate` again.
- **"ElevenLabs timed different text"**: the service altered the text, often a number or symbol. Write it out in words.
- **"no style for material slot"**: add the slot to `packages/style/src/materials.ts`.
- **Blank 3D in a render**: Remotion must use the `angle` renderer, set in `studio/remotion.config.ts`. Machines without a GPU need `swangle`.
