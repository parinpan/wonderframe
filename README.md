# Wonderframe

**The world, one frame at a time.**

A local-first studio for accurate, narrated 3D explainers. Objects, sets and performances are built in Blender from real data, narration sets the timing, and Remotion cuts and finishes the film.

```bash
npm install
```

```bash
npm run wf render moon-same-side
```

The first episode, _Why we only see one side of the Moon_, lands in `out/moon-same-side.mp4`.

To render the vertical proof (over an hour at full quality; add `-- --draft` for a quick look):

```bash
npm run wf film moon-same-side proof
```

| Package                 | Role                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `@wonderframe/core`     | Episode, asset, fact and narration formats; the timeline                              |
| `@wonderframe/style`    | Colour, light, materials, lenses, motion, type, voice (**provisional**)               |
| `@wonderframe/assets`   | Blender scripts, GLB models, manifests, typed registry                                |
| `@wonderframe/stage`    | Scene templates, characters, camera, captions                                         |
| `@wonderframe/film`     | Vertical films: the Blender kit, versioned creative library, cut, captions and finish |
| `@wonderframe/pipeline` | The `wf` command: assets, narrate, check, stills, render, film, library               |

- [Getting started](docs/getting-started.md)
- [Extending](docs/extending.md)
- [Art direction](docs/art-direction.md), awaiting approval
- [Creative direction of the first episode](docs/creative-direction.md)

Claude Code skills in `.claude/skills/` cover each production step (`wf-*`), next to Remotion's official skills (`remotion-*`).

## Credits and licences

- Moon elevation and colour: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit). NASA does not endorse this project.
- Coastlines: made with [Natural Earth](https://www.naturalearthdata.com), public domain.
- Typeface: Bricolage Grotesque, SIL Open Font License 1.1.
- **Remotion** is free for individuals and companies of up to 3 people. Larger companies need a [paid licence](https://www.remotion.dev/docs/license).
- **ElevenLabs:** check that your plan allows publishing before you release a video.

## The production engine

New videos are declared, not programmed. See [docs/engine.md](docs/engine.md) and the first example, [productions/padlock](productions/padlock/production.ts).

```bash
npm run wf board padlock
npm run wf draft padlock
```
