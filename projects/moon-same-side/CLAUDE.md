# Why we only see one side of the Moon

**Finished. Never regenerate, re-render or edit these videos, their plates or their narration.** They are the owner's references. This must pass:

```bash
npm run verify -w @wonderframe/project-moon-same-side
```

Two films: a 30-second landscape episode and a 13-second vertical proof, both in `out/moon-same-side/`. Their style frames and first take are still in `out/style-frames/` and `out/take-1/`, because those folders are locked.

- `toolkit/` is the first engine, kept as it was. It belongs to this project alone. Do not extend it, import it elsewhere or copy its habits into shared code. Its build and render commands are in the git tag `moon-references`.
- Its models of Earth, the Moon and Pip, and the materials in `toolkit/film/blender/kit/`, are worth porting when a new film needs them. `toolkit/film/library.json` lists them. Rebuild them as assets of that project, with surfaces asked for by role.
- The linters skip this folder. Its tests still run.
- To look at the films in Remotion Studio: `npm run studio -w @wonderframe/project-moon-same-side`.

## What we would do differently

- The episode explained with arrows and labels, like a slide. Light was flat, three shots in a row used one locked camera, and nothing happened in the first second.
- The proof never shows the Moon from Earth, which is the point. Its near-side pointer is unexplained and slips out of sight, and Pip only watches.
- The orrery works because its arm holds the Moon still, which is the lesson. The first view hid the Moon behind Earth until the camera rose.

## Credits

- Moon elevation and colour: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit). NASA does not endorse this project.
- Coastlines: made with [Natural Earth](https://www.naturalearthdata.com), public domain.
- Typeface: Bricolage Grotesque, SIL Open Font License 1.1.
