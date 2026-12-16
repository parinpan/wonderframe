---
name: wf-research
description: Research a Wonderframe episode topic and write its sourced fact sheet. Use when starting a new episode, or when a script needs a claim, number or date checked.
---

# Research an episode

**Input:** a topic or question. **Output:** `episodes/<id>/facts.json`.

1. State the one thing a viewer should understand at the end, in a single sentence. If it needs "and", split the episode.
2. Find the common misconception. The story usually turns on it.
3. Collect facts from primary sources: space agencies, standards bodies, peer-reviewed work, museum or university pages. Open each page and read the figure yourself. Search snippets and memory are not sources.
4. Write `facts.json` to match `FactSheetSchema` in `packages/core/src/fact.ts`. Give each fact its exact value, units, URL and the date you read it.
5. List in `simplifications` everything the pictures will bend or leave out.

Rules
- If sources disagree, record the range and say so in `note`.
- If you cannot find a source for a claim, drop the claim. Do not soften it and keep it.
- Copy numbers, not prose. Keep no long quotations.
- Check the licence of every dataset before an asset depends on it.

**Done when** every planned claim has a source you opened, and `npm run wf check <id>` reports no unsourced scene.
