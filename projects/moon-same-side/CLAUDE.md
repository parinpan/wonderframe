# Why we only see one side of the Moon

**Finished. Never regenerate, re-render or edit these videos, their plates or their narration.** They are the owner's references. This must pass:

```bash
npm run wf verify moon-same-side
```

`npm run wf explain moon-same-side` reads its record in `project.json`: what it was, what made it, and where each film was declared, in `record/`. Every other `wf` command refuses it.

Two films: a 30-second landscape episode and a 13-second vertical proof, both in `out/moon-same-side/`. Their style frames and first take are still in `out/style-frames/` and `out/take-1/`, because those folders are locked.

- The first engine that made it was removed on 18 December 2026. The git tag `moon-references` holds it, and the archive the record names runs it offline. Never bring it back here or copy its habits into shared code. `docs/what-was-removed.md` lists what went. Paths in `docs/creative-direction.md`, such as `toolkit/style`, are in that tag. Keep `biome.json`: it keeps the formatter away from these files.
- Its models of Earth, the Moon and Pip, its materials and the rest of its library have moved to the `night-workshop` profile and the `solar-system` pack. `profiles/night-workshop/docs/where-it-came-from.md` says where each part went.

## What we would do differently

- The episode explained with arrows and labels, like a slide. Light was flat, three shots in a row used one locked camera, and nothing happened in the first second.
- The proof never shows the Moon from Earth, which is the point. Its near-side pointer is unexplained and slips out of sight, and Pip only watches.
- The orrery works because its arm holds the Moon still, which is the lesson. The first view hid the Moon behind Earth until the camera rose.

## Credits

- Moon elevation and colour: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit). NASA does not endorse this project.
- Coastlines: made with [Natural Earth](https://www.naturalearthdata.com), public domain.
- Typeface: Bricolage Grotesque, SIL Open Font License 1.1.
