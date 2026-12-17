---
name: research-facts
description: Research a topic and write a project's sourced fact sheet. Use for projects that chose the fact review, when starting one or when a claim, number or date needs checking.
---

# Research the facts

**Input:** a topic or question. **Output:** `projects/<id>/facts.json`.

1. Collect facts from primary sources: official bodies, standards, peer-reviewed work, museum or university pages. Open each page and read the figure yourself. Search snippets and memory are not sources.
2. Write `facts.json` to match `FactSheetSchema` in `src/fact-sheet.ts`. Give each fact its exact value, units, URL and the date you read it.
3. List in `simplifications` everything the pictures will bend or leave out.

Rules
- If sources disagree, record the range and say so in `note`.
- If you cannot find a source for a claim, drop the claim. Do not soften it and keep it.
- Copy numbers, not prose. Keep no long quotations.
- Check the licence of every dataset before an asset depends on it.

**Done when** every planned claim has a source you opened, and `npm run wf survey <id>` reports no unsourced shot.
