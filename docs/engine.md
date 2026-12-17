# Using the engine

You say what happens. The engine works out how.

```
words + shots ──compile──▶ plan ──survey──▶ plates ──compose──▶ film
```

`docs/architecture.md` explains the layers. This page is about making a film.

## Start a project

```
projects/<id>/
  CLAUDE.md          purpose, workflow, rules, approvals
  project.json       every choice, by name, and the keywords only it may use
  production.json    shots
  words/en.json      everything said or written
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
  "renderer": "blender",
  "compositor": "remotion",
  "narrator": null,
  "reviews": []
}
```

Names are folders: `"renderer": "blender"` is `extensions/renderer-blender`, and `"social/landscape"` is `landscape.json` in `extensions/formats-social`.

## Declare shots

```json
{
  "id": "cooling",
  "say": "cooling",
  "set": { "id": "set.kitchen" },
  "cast": { "kettle": { "id": "thing.kettle", "options": { "size": "small" } } },
  "camera": { "on": "kettle.whole", "framing": "wide" },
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

All but `attend` may say how many `seconds` they take, and `run` which `curve` it follows: `settle`, `cruise`, `snap`, or one that somebody added.

The camera has controls too, such as `camera.turn` and `camera.distance`. They move it around the view it has, and only a verb that layers movement can use them.

`npm run wf check <project>` refuses a name that does not exist. It also writes a schema with every name that does. Put `"$schema": "../../.wonderframe/<project>/production.schema.json"` first in `production.json`, and an editor completes them as you type.

Every shot needs a set from the project's assets. An empty one is allowed.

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

Plates live in `.wonderframe/<project>/`, named by a hash of everything that can change them. A render never deletes one.
