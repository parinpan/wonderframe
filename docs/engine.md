# Using the engine

You say what happens. The engine works out how.

```
words + shots ──compile──▶ plan ──survey──▶ pictures ──compose──▶ film
```

`docs/architecture.md` explains the layers. This page is about making a film.

## Start a project

```
projects/<id>/
  CLAUDE.md          purpose, workflow, rules, approvals
  project.json       every choice, by name, and the keywords only it may use
  production.json    shots
  words/en.json      everything said or written
  pictures/          drawings and photos, if it has any
  assets/            models and sets, if it has its own
```

```json
{
  "id": "tea",
  "summary": "Why tea goes cold.",
  "keywords": ["teapot"],
  "profile": "somebodys-look",
  "format": "social/landscape",
  "language": "en",
  "renderers": ["blender"],
  "compositor": "remotion",
  "narrator": null,
  "reviews": [],
  "packs": []
}
```

Names are folders: the renderer `"blender"` is `extensions/renderer-blender`, and `"social/landscape"` is `landscape.json` in `extensions/formats-social`.

## Declare shots

```json
{
  "id": "cooling",
  "say": "cooling",
  "layers": [
    {
      "kind": "stage",
      "set": { "id": "set.kitchen" },
      "cast": { "kettle": { "id": "thing.kettle", "options": { "size": "small" } } },
      "camera": { "on": "kettle.whole", "framing": "wide" },
      "light": "interior",
      "lightFor": "kettle.whole",
      "guide": "none",
      "creep": "none"
    }
  ],
  "beats": [
    {
      "cue": "lid",
      "actions": [{ "verb": "run", "target": "kettle.lid", "to": "off" }],
      "note": "It must clear the steam."
    }
  ]
}
```

`say` names the shot's words; a shot without them needs `seconds`. A beat happens on a `{cue}` marked in the words, or at `start`, `plusSeconds` later or earlier. A `note` is for people.

| Verb       | Takes                     | Does                                                             |
| ---------- | ------------------------- | ---------------------------------------------------------------- |
| `attend`   | `target`                  | Moves the viewer's eye, in the profile's own way                 |
| `run`      | `target`, `to`            | Works a control to a named position                              |
| `reveal`   | `target`, `as`            | Opens something the way its contract says                        |
| `annotate` | `target`, `words`, `side` | Labels it. Labels above or below get their own room in the frame |
| `camera`   | `on`, `framing`           | Travels to a new view                                            |
| `write`    | `words`, `at`, `seconds`  | Writes words on their own, at the `top`, `middle` or `bottom`    |

A stage must also say these. `none` is an answer, but silence is not:

| Field      | Is                                                                                    |
| ---------- | ------------------------------------------------------------------------------------- |
| `light`    | Which of the profile's lights                                                         |
| `lightFor` | The part it is lit for, so that light stays where it is when the camera moves         |
| `guide`    | Which of the profile's ways to draw the eye follows `attend`, such as a lamp          |
| `creep`    | Which of the profile's slow approaches the camera makes, from the first frame to last |

All but `attend` may say how many `seconds` they take, and `run` which `curve` it follows: `settle`, `cruise`, `snap`, or one that somebody added.

A stage's camera has controls too, such as `stage.orbit` and `stage.distance`. They move it around the view it has, and only a verb that layers movement can use them.

`npm run wf check <project>` refuses a name that does not exist. It also writes a schema with every name that does. Put `"$schema": "../../.wonderframe/<project>/production.schema.json"` first in `production.json`, and an editor completes them as you type.

## Layers

A shot's `layers` lie over each other, the first at the back. With none, it is a title card.

| Kind      | Takes                  | Is                                                                                         |
| --------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| `stage`   | As above               | A 3D scene, for a renderer that draws stages                                               |
| `picture` | `file`, `fit`, `parts` | One `.png`, `.jpg` or `.svg` from the film's folder. Its `parts` are places to put a label |

Every kind may also say:

| Field      | Is                                                                                                                            |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `name`     | What beats call it. Without one, its kind's name: `stage.opacity`, `picture.opacity`                                          |
| `area`     | `left`, `top`, `width` and `height`, as shares of the picture. Without one, it fills the picture                              |
| `mask`     | `{ "shape": "ellipse" }`, `{ "shape": "rounded", "corner": 0.1 }`, or `{ "picture": "pictures/torn.png" }`, shown where solid |
| `renderer` | Which renderer draws it, where the film has two that could                                                                    |

An inset is a layer with an `area`. A fade is the layer's `opacity`, from `shown` to `hidden`:

```json
{ "verb": "run", "target": "picture.opacity", "to": "hidden", "seconds": 0.5, "curve": "settle" }
```

To let something begin hidden, give the shot `"begin": { "picture.opacity": "hidden" }`.

It must say how many `seconds` it takes and which `curve` it follows, because a fade has no usual speed. To stop half-way, write a verb: `run` knows only `shown` and `hidden`.

A picture, with a place that a label can point at:

```json
{
  "kind": "picture",
  "file": "pictures/map.svg",
  "fit": "whole",
  "parts": { "coast": { "left": 0.1, "top": 0.4, "width": 0.2, "height": 0.1 } }
}
```

`fit` is `whole`, which shows all of it and may leave the sides empty, or `fill`, which covers the area and may cut the picture. `parts` are shares of the picture, not of its area. Beats call this one `picture.coast`, and all of it `picture.whole`.

A film of words and pictures needs no renderer: `"renderers": []`. `test/proofs/films/siphon` is a whole one.

## Depart from the profile

A film may adjust its own copy of one profile, in `project.json`:

```json
"overrides": [
  {
    "profile": "somebodys-look",
    "path": "layers.stage.creeps.slow",
    "value": 0.02,
    "why": "the kettle is so small that the usual creep looks like a push"
  }
]
```

`path` must be something that the profile says. In any other look the override is left alone, and `wf` says so.

## Add a movement

| You want                                | Write                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------ |
| The same few actions again and again    | A **phrase**: JSON, with `{blanks}` for names and numbers. No code       |
| Something no action does                | A **verb**: `defineVerb({ data, play })`, whose `play` writes to a score |
| Another way to speed up or to slow down | A **curve**: how far it has got, 0 to 1                                  |

For one film, put the files in its `code/` and list them under `adds` in `project.json`. For many, make a pack: a folder `extensions/pack-<name>` that lists them under `wonderframe` in its `package.json`. The film names it in `packs`. A profile's own are there for every film that chose the profile.

```json
{ "adds": { "verbs": { "wobble": "./code/wobble.ts" }, "phrases": "./phrases.json" } }
```

A whole verb, which rocks something for as long as it is told:

```ts
import { ControlSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'

export default defineVerb({
  data: z.strictObject({ target: ControlSchema, seconds: z.number().positive(), by: z.number() }),
  play({ target, seconds, by }, { control, early, framesFor }) {
    const length = framesFor(seconds)
    const rock = (frame: number) => {
      const share = (frame - early) / length
      return share > 0 && share < 1 ? by * Math.sin(share * Math.PI * 4) : 0
    }
    control(target).layer(rock, { frame: early, length })
  },
})
```

The film then uses `"verb": "<film, pack or profile>/wobble"`. `engine/standard/src/verbs` has more to copy from, and `engine/core/src/action.ts` says all that a score offers.

- **A movement may look only at its frame.** `wf check` works every shot out twice, in opposite orders, and refuses one that differs. Ask the score for pens and places while `play` runs, not while a frame is worked out.
- **Frames are whole numbers.** `framesFor` turns seconds into them.
- **A curve must come to rest at 1.** It is asked about shares above 1 too, so end with `Math.min(1, share)`, or let it settle soon after.
- **To use a particular curve in a verb, import it** from `@wonderframe/standard`. `score.curve` finds only those that the film or its cast names.

## Add a kind of layer

Footage, a chart or a map that draws itself would each be one. Make a pack that lists a file under `layers`, made with `defineLayer`. `engine/core/src/layer-kind.ts` says what it may offer, and `engine/standard/src/layers/picture.ts` is the shortest one to copy from.

It ends as a **source**: the name of a player, the files it may load, and plain data. Two players exist in every compositor:

| Player   | Shows                           | Its `data`                                                                |
| -------- | ------------------------------- | ------------------------------------------------------------------------- |
| `frames` | One numbered picture each frame | `null`. The files are named `0000.png`, `0001.png` and so on              |
| `still`  | One picture throughout          | `file`, and `left`, `top`, `width` and `height` in the layer's own pixels |

For anything else, list your own player too, once for each compositor it should work in. A whole `package.json`:

```json
{
  "name": "@wonderframe/pack-gauges",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "description": "Bars that fill up.",
  "dependencies": { "@wonderframe/compositor-remotion": "*", "@wonderframe/core": "*", "zod": "^4.6.7" },
  "wonderframe": {
    "layers": { "bar": "./bar.ts" },
    "players": { "remotion": { "bar": "./bar-player.tsx" } }
  }
}
```

The source calls that player `gauges/bar`. It gets its frame, its size, the style and the data, and may look at nothing else:

```tsx
import type { PlayerProps } from '@wonderframe/compositor-remotion'

interface Bar {
  readonly colour: string
  readonly first: number
  readonly levels: readonly number[]
}

export default function BarPlayer({ data, frame, size }: PlayerProps) {
  const { colour, first, levels } = data as Bar
  const width = (levels[frame - first] ?? 0) * size.width
  return <div style={{ position: 'absolute', width, height: size.height, backgroundColor: colour }} />
}
```

- **A track starts before the shot does,** at `frames.first`, because motion blur looks at the frame before. Put `frames.first` in the data, and read `track[frame - first]`.
- **A player may not remember anything.** Frames are drawn in any order, in several windows at once. React state, timers, CSS animations and variables outside the function are refused.

`test/proofs/support/gauges.ts` has the layer that goes with it.

## Add an asset

A film's assets are in its `assets/` folder. What goes inside depends on the renderer; see its README. Every resource publishes a contract:

- **anchors**: named parts. They follow the parts, so they cannot drift.
- **controls**: usually 0 to 1, with named positions. One that several movements may share says `mix`: `add` or `multiply`.
- **slots**: what each surface is _for_, in the asset's own words. The profile decides how it looks.
- **data** and **sources**.

Make impossible states impossible: an asset should raise an error rather than show something that could not happen.

Then run `npm run wf resources <project> -- --refresh`.

## Commands

`npm run wf` lists them. Every one takes a project, and `--profile=<name>` shows it in another look.

### Work with the preview open

`npm run wf preview <project>` opens a window at once, with whatever was drawn before, and draws the rest in the background: first a few storyboard pictures of every shot, then drafts. Every edit to the project's files shows by itself.

A picture that is not the film's own for that moment says so: `out of date`, `not drawn yet: nearest picture`, `no picture yet`, or `moves with something not measured yet`. Labels are left out until their shot is measured, and the bottom of the window says which shots. Everything else has the timing, staging and words of the final.

Problems appear at the bottom too. After an edit that cannot be compiled, the film stays as it was before. A drawing or recording that cannot be read is tried again every second.

A change to code or to `project.json` needs the preview opened again, and an asset that changed needs `wf resources <project> -- --refresh`. Render only with `wf`: the button in the window would save the marks too.

Rendered pictures live in `.wonderframe/<project>/`, named by a hash of everything that can change them. A render never deletes one.
