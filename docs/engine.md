# Using the engine

You say what happens. The engine works out how.

```
words + shots ──compile──▶ plan ──survey──▶ pictures ──compose──▶ film
```

`docs/architecture.md` explains the layers. This page is about making a film.

## Start a project

```
projects/<id>/
  CLAUDE.md          purpose, status, and what nobody may do to it
  RULES.md           what only this film needs
  project.json       every choice, by name, and the keywords only it may use
  production.json    shots
  words/en.json      everything said or written
  pictures/          drawings and photos, if it has any
  resources/         models and sets that only it could want, if it has any
  production.lock.json   exactly what it is made from, written by wf lock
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
  "workflow": "explainer",
  "reviews": [],
  "packs": []
}
```

Names are folders: the renderer `"blender"` is `extensions/renderer-blender`, and `"social/landscape"` is `landscape.json` in `extensions/formats-social`. `workflow` may be left out: it only brings skills.

A profile may have films of its own, to show and measure what it has. They are the same, in `profiles/<profile>/films/<film>/`, and commands call one `<profile>/<film>`. They are always in that profile's look.

## Declare shots

```json
{
  "id": "cooling",
  "say": "cooling",
  "layers": [
    {
      "kind": "stage",
      "set": { "fits": "staging/tabletop" },
      "cast": { "kettle": { "id": "kitchenware/kettle", "options": { "size": "small" } } },
      "camera": { "on": "kettle.whole", "framing": "wide" },
      "light": "interior",
      "lightFor": "kettle.whole",
      "guide": "none",
      "creep": "none"
    }
  ],
  "begin": { "kettle.lid": "on" },
  "beats": [
    {
      "cue": "lid",
      "actions": [{ "verb": "run", "target": "kettle.lid", "to": "off", "seconds": 0.6, "curve": "settle" }],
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

### Who is on the stage

- **`set` and each of the `cast`** are resources, by `id`: `kitchenware/kettle` is the kettle of whoever owns `kitchenware`, which is a pack, the film's profile, or the film itself. `npm run wf resources <project>` lists what the film may use, and what each offers.
- **By meaning instead**, with `fits`: `staging/tabletop` is a level place to put things, and each profile answers with its own. Then a film works in any look that answers. What only one answer can be asked goes in `options`, by its id: `"options": { "somebodys-look/workbench": { "lamp": "on" } }`.
- **Somewhere of its own:** `at`, `turn` in degrees, and `size`. `"on": "stage.hook"` puts something on a mark of another, and it moves along.
- **`begin`** says where each control is when the shot opens, such as `"kettle.lid": "on"`.

**What nobody states is an error**, unless the resource has a default for it. Such a default has a reason, and a date on which the owner approved it. Drafts may use one without, and say so. A final refuses.

A stage must also say these. `none` is an answer, but silence is not:

| Field      | Is                                                                                    |
| ---------- | ------------------------------------------------------------------------------------- |
| `light`    | Which of the profile's lights                                                         |
| `lightFor` | The part it is lit for, so that light stays where it is when the camera moves         |
| `guide`    | Which of the profile's ways to draw the eye follows `attend`, such as a lamp          |
| `creep`    | Which of the profile's slow approaches the camera makes, from the first frame to last |

All but `attend` may say how many `seconds` they take, and `run` and `reveal` which `curve` they follow: `settle`, `cruise`, `snap`, or one that somebody added. A control has no usual speed unless its resource says so.

A stage's camera has controls too, such as `stage.orbit` and `stage.distance`. They move it around the view it has, and only a verb that layers movement can use them.

So may a stage's light. A profile lists the lamps that can be moved under `layers.stage.lights`, as shares of their usual strength, and a film works them as any control: `stage.light.window`.

A verb that follows something asks `score.place(part, { lateFrames, seenFrom })`. With `seenFrom`, it is told where the part is as seen by a member, from where the film put it, so nobody says twice where that one stands.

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

A kind that can show one resource by itself may also offer `alone`, for `wf gallery`: the kinds of name it must be told, such as `Framing`, and the layer that shows one resource, option and part. It gets the same kind of layer from the film's own shots, so that it can start a thing as the film starts it. The stage's is in `engine/standard/src/layers/stage.ts`.

## Add a resource

A model, a set or a prop is a folder `resources/<name>/`, in whatever owns it. For one film, that is the film. For one look, the profile. For any look, a pack. Its name is then `<owner>/<name>`. Moving one later means moving its folder.

```
extensions/pack-kitchenware/resources/kettle/
  resource.json   what it is, whoever draws it
  kettle.py       one way to draw it
```

```json
{
  "summary": "A kettle with a lid that lifts.",
  "tags": ["kitchen"],
  "licence": "original",
  "parts": { "whole": "All of it", "lid": "The lid" },
  "marks": { "spout": "The end of the spout" },
  "controls": {
    "lid": { "summary": "Lifts the lid off", "positions": { "on": 0, "off": 1 }, "mix": "exclusive" }
  },
  "options": { "size": { "values": ["small", "large"] } },
  "surfaces": { "metal-bright": "The body", "timber": "The handle" },
  "forms": { "blender": "./kettle.py" }
}
```

| Field      | Is                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `parts`    | What a film may point at, light or follow                                                                                                                                                                    |
| `marks`    | Where something else may stand, and move along                                                                                                                                                               |
| `controls` | What a film may move, by named positions. `mix` says whether movements may share it: `exclusive`, `add` or `multiply`. `rest` names the position that changes nothing, where a film that says nothing begins |
| `options`  | What a film must choose before it is built                                                                                                                                                                   |
| `surfaces` | What each surface is _for_. The profile decides how that looks, so a resource never picks a colour. One may also say what it `gives` a look to paint with, such as how ripe each spot is                     |
| `reveals`  | How `reveal` opens a part: the control, and the position to run it to                                                                                                                                        |
| `fits`     | What it claims to mean, such as `staging/tabletop`. It is built by itself and measured, and a false claim stops the film. `wf check` builds nothing, so it says when a claim was not measured yet            |
| `uses`     | Others whose drawing code its own draws with, without containing them. A preview is drawn again when one changes                                                                                             |
| `contains` | Others it is built from, each on one of its marks. Their parts go by longer names: `trolley.kettle.lid`. An option may be handed on: `"size": "{size}"`                                                      |
| `lamps`    | What each light that it brings along is for. The profile decides its colour                                                                                                                                  |
| `data`     | Every other file it opens                                                                                                                                                                                    |
| `forms`    | Ways to draw it, and the file for each. A renderer takes the first it can read; its README says which, and what must be in the file                                                                          |

`summary`, `licence`, `parts`, `surfaces` and `forms` must be there.

- **The definition is a promise.** Whoever draws it compares it with what was really built, and stops at any part, mark, control or surface that differs.
- **A surface may belong to one option only.** Then it is missing from the others without complaint. A surface that no option ever has is a mistake, which the pack's own test finds.
- **Make impossible states impossible:** raise an error rather than show something that could not happen.
- **A default needs a reason and the owner's approval,** in a control or an option: `"default": { "value": "small", "because": "...", "approved": null }`. Numbers that were right in one film belong in that film.

**To dress somebody's resource** for one look, name it under `from`, and say only what differs. It has no shape of its own, and cannot dress something that is dressed already:

```json
{
  "summary": "The kettle, in this look's tired enamel.",
  "licence": "original",
  "from": "kitchenware/kettle",
  "options": { "size": "small" },
  "surfaces": { "metal-bright": "worn-enamel" }
}
```

## Commands

`npm run wf` lists them. Every one takes a project, and `--profile=<name>` shows it in another look.

### Ask where something comes from

`npm run wf explain <project>` prints every value, thing, default, rule and skill that the film is made with, and the origin of each. Add words to keep only what has them all: `npm run wf explain <project> -- captions`.

### Lock it, and make the final

`project.json` says what you chose. `npm run wf lock <project>` writes down what that came to, in `production.lock.json`: a hash for every shot and layer, and for every file that its pictures are made from.

`npm run wf final <project>` makes the film, or with `--frames=10,200` single stills of it. It refuses, and says which layers and files, when:

- the film differs from its lock in anything that could change a picture, including the version of a tool
- something it is made from is not committed to Git
- it leans on a default that the owner has not approved, or would lose its voice
- it is asked for in another look than its own

It checks again just before publishing, so an edit during a long render publishes nothing. Beside each file goes a receipt with the commit and the hash of the lock. Whoever checks out that commit, with the tools at the versions the lock names, can draw the same film, to within the noise of rendering.

- **Hashes decide, not version numbers.** A new light that the film does not use, or a raised version, changes nothing. An edit to the renderer does, even to a comment, because only drawing it again could prove otherwise.
- **`wf lock` refuses when a shared thing changed but its owner's version did not.** Raise it first.
- **To look rather than deliver,** use `wf frames`. Its pictures go to `.wonderframe/`, get no receipt, and it says what would have kept them from being finals.

### Work with the preview open

`npm run wf preview <project>` opens a window at once, with whatever was drawn before, and draws the rest in the background: first a few storyboard pictures of every shot, then drafts. Every edit to the project's files shows by itself.

A picture that is not the film's own for that moment says so: `out of date`, `not drawn yet: nearest picture`, `no picture yet`, or `moves with something not measured yet`. Labels are left out until their shot is measured, and the bottom of the window says which shots. Everything else has the timing, staging and words of the final.

Problems appear at the bottom too. After an edit that cannot be compiled, the film stays as it was before. A drawing or recording that cannot be read is tried again every second.

A change to code, to a resource or to `project.json` needs the preview opened again. Render only with `wf`: the button in the window would save the marks too.

Rendered pictures live in `.wonderframe/<project>/`, named by a hash of everything that can change them. A render never deletes one.

### See every resource

`npm run wf gallery <project> framing=<name> light=<name>` draws every resource that the film may use, alone, in its look: each combination of the options that are still open, and its whole, or each part where it has no whole. It writes one page, `.wonderframe/<project>/gallery/<look>/index.html`, whose pictures load as you scroll. Name owners after the film to draw only theirs: `-- framing=wide light=interior kitchenware`. Without names, it says which ones the look has.

- **Only what changed is drawn.** A preview is drawn again when a file of its resource, or of what it is made of, changes, or the engine, an extension, the profile, the lockfile, the film's choices or how it is shown. Nothing changed takes about a second, even with 5,000 resources. A new Blender alone is not noticed: delete the gallery's folder to draw all again.
- **A thing starts as the film first shows it.** A control that the film never starts, and whose resource says nothing either, keeps its preview from being drawn, and the page says which.
- **What the checks find is under each picture.** A preview is drawn even so, as a storyboard is. One that cannot be drawn says why, and is tried again next time.

### Make room

`npm run wf cache` says how much each film keeps: what can be made again, and everything else it keeps: stills, saved shots, galleries and what commands work in. `npm run wf cache -- --keep=20GB` drops what was used longest ago, across every film, until that much is left. Add a project to trim only its own. Nothing being drawn is touched, and neither are stills or saved shots. Sizes are in powers of ten, as disks are sold.

### When a film is finished

A project whose delivered files may never change lists them, with their checksums, in a list that `protected.json` names. Its `project.json` is then a record, not a set of choices:

| Field           | Says                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| `id`, `summary` | What it is called, and what it was about                                                                        |
| `status`        | `finished`                                                                                                      |
| `madeWith`      | The engine that made it, the Git tag that holds that engine, and where its archive is                           |
| `films`         | Each film: its title, its delivered file, which must be protected, and the file in the project that declared it |
| `kept`          | Other files of the project worth reading, by what they are                                                      |
| `sha256`        | The checksum of every file it declares or keeps, which are not among the protected files                        |
| `note`          | Anything else a reader should know, if anything                                                                 |
| `keywords`      | Its own names, kept out of shared code as any project's are                                                     |

`npm run wf explain <project>` reads the record. `npm run wf verify <project>` checks it and every protected file, and `npm run wf verify` checks every finished film. Every other command refuses, because nothing is made from a finished film again. A film made by an older engine is never staged again in a newer one, which would describe a picture that never existed.
