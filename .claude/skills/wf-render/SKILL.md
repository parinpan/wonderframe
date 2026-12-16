---
name: wf-render
description: Record narration for and render a Wonderframe episode to its final MP4, then verify the file. Use when asked to render, export or deliver an episode.
---

# Render

> **Films** render with `npm run wf film <episode> <film>`; see `wf-film`. Rendering without errors is not the finish line: run `wf-review`.

1. `npm run wf narrate <id>` records with ElevenLabs. It needs `.env` (see `.env.example`) and spends credits, so confirm with the user first. Unchanged scenes are reused. Never open `.env` or print its values.
2. `npm run wf render <id>` runs the check and writes `out/<id>.mp4`.
3. Verify the file:

```bash
ffprobe -v error -count_frames -show_entries stream=codec_type,codec_name,width,height,nb_read_frames -of compact out/<id>.mp4
ffmpeg -hide_banner -i out/<id>.mp4 -af ebur128 -vf blackdetect=d=0.1 -f null - 2>&1 | tail -20
```

Settings live in `studio/remotion.config.ts`. The `angle` renderer it uses can leak memory on long renders; for episodes over a few minutes, render parts with `--frames=0-1799` and join them. For anything else, see the official `remotion-render` skill.

**Done when** frame count, size and audio track are right, there are no black stretches, and you have looked at frames from the MP4 itself.
