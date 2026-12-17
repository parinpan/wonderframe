# Remotion compositor

Puts plates, words and sound together in Remotion, and draws storyboards.

A profile supplies `looks['compositor-remotion'] = { skin }`: the path of a module whose default export is a `Skin` with `Captions`, `Labels` and `Finish`. It is given finished phrases, word timings and label boxes, so it decides only how words look and enter. `kit` has parts to build one from. Each takes its whole look as a prop and has no defaults, and a skin may use none of them.

Only the chosen skin is bundled: the compositor writes a small entry file for it in `.wonderframe/<project>/`. The film arrives separately, as data, so a new word does not mean a new bundle.

Remotion's official skills are in `.claude/skills/`, and `skills-lock.json` records their source. Plain Remotion advice applies to skins and to `kit`.

**Licence:** Remotion is free for individuals and companies of up to 3 people. Larger companies need a [paid licence](https://www.remotion.dev/docs/license).
