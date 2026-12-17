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
  package.json       @wonderframe/project-<id>: what it uses, and keywords only it may use
  project.ts         every choice
  production.ts      shots
  words/en.json      everything said or written
  assets/            models and sets, if it has its own
```

```ts
export default defineProject({
  id: 'tea',
  profile: somebodysLook,
  format: landscapeHd,
  language: 'en',
  renderer: blender(),
  compositor: remotion(),
  narrator: null,
  assets: [teaAssets],
  reviews: [],
})
```

## Declare shots

A shot names a set, a cast, an opening camera and beats. `say` names its words; a shot without them needs `seconds`. A beat happens on a `{cue}` marked in the words, or at `start`.

| Verb                                | Does                                                             |
| ----------------------------------- | ---------------------------------------------------------------- |
| `attend(anchor)`                    | Moves the viewer's eye, in the profile's own way                 |
| `run(control, { to })`              | Works a control to a named position                              |
| `reveal(anchor, { as })`            | Opens something the way its contract says                        |
| `annotate(anchor, words, { side })` | Labels it. Labels above or below get their own room in the frame |
| `moveCamera(anchor, framing)`       | Travels to a new view                                            |

Every shot needs a set from the project's assets. An empty one is allowed.

## Add an asset

An asset pack is a folder with an `AssetPack`, such as `{ id: 'tea_assets', path: import.meta.dirname }`. What goes inside depends on the renderer; see its README. Every resource publishes a contract:

- **anchors**: named parts. They follow the parts, so they cannot drift.
- **controls**: 0 to 1, with named positions.
- **slots**: what each surface is _for_, in the asset's own words. The profile decides how it looks.
- **data** and **sources**.

Make impossible states impossible: an asset should raise an error rather than show something that could not happen.

Then run `npm run wf resources <project> -- --refresh`, which also writes the types that catch misspelled names.

## Commands

`npm run wf` lists them. Every one takes a project, and `--profile=<name>` shows it in another look.

Plates live in `.wonderframe/<project>/`, named by a hash of everything that can change them. A render never deletes one.
