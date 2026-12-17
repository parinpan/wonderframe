# Remotion compositor

Puts layers, words and sound together in Remotion, and draws storyboards.

In `profile.json`, `extensions` has `"compositor-remotion": { "skin": "./remotion/skin.tsx" }`: a module in the profile's folder whose default export is a `Skin` with `Captions`, `Labels` and `Finish`, and with `Titles` if its profile says how titles look. It is given finished phrases, word timings and the boxes of labels and titles, so it decides only how words look and enter. `kit` has parts to build one from. Each takes its whole look as a prop and has no defaults, down to the soft edge behind the words, and a skin may use none of them. A test refuses a bare number in `kit`, in `players` and in whatever else draws a film.

Layers lie under every word, from back to front, each in its own box with its own opacity and mask. `src/layers.tsx` draws them, and a **player** fills each box. `src/players` has `frames`, for numbered pictures, and `still`, for one. A pack may bring others: `Player` in `src/player.ts` is all that one has to be.

Only the chosen skin and the players a film uses are bundled, or every player for a preview, since the next edit may need another: the compositor writes a small entry file for them in `.wonderframe/<project>/`. The film arrives separately, as data, so a new word does not mean a new bundle.

Remotion's official skills are in `.claude/skills/`, and `skills-lock.json` records their source. Plain Remotion advice applies to skins and to `kit`.

**Licence:** Remotion is free for individuals and companies of up to 3 people. Larger companies need a [paid licence](https://www.remotion.dev/docs/license).
