# ElevenLabs narrator

Records narration with a time for every letter. A project chooses it with `"narrator": "elevenlabs"`. Its profile says how the voice should sound, under `extensions`, in `"narrator-elevenlabs"`: `modelId`, `seed` and `settings`. The key and the voice come from `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` in `.env`.

- **Every new take costs credits.** `wf narrate <project>` lists what is missing, and only `--record` speaks. Ask the owner first. Unchanged lines are never bought twice.
- Only the script is sent.
- "ElevenLabs timed different text": it altered a number or symbol. Write it out in words.
- Check that your plan allows publishing before you release a film.
