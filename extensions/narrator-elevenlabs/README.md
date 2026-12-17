# ElevenLabs narrator

`elevenLabs({ modelId, seed, settings })` records narration with a time for every letter. The project decides how the voice should sound; the key and the voice come from `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` in `.env`.

- **Every new take costs credits.** `wf narrate <project>` lists what is missing, and only `--record` speaks. Ask the owner first. Unchanged lines are never bought twice.
- Only the script is sent.
- "ElevenLabs timed different text": it altered a number or symbol. Write it out in words.
- Check that your plan allows publishing before you release a film.
