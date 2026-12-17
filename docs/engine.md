# The production engine

You say what happens. The engine works out how.

```
words + shots ──compile──▶ plan ──survey──▶ plates ──compose──▶ film
 productions/    core       data   Blender   Blender   Remotion
```

| Package            | Owns                                                   | Must never                           |
| ------------------ | ------------------------------------------------------ | ------------------------------------ |
| `core/production`  | Vocabulary, schema, compiler, survey checks            | Know a renderer, a look or a subject |
| `renderer-blender` | Blender process, generic stage, survey, cache keys     | Name an asset or a profile           |
| `library`          | Assets and sets, one per file, each with a contract    | Choose a colour                      |
| `profile-*`        | Materials, lights, lenses, pacing, type, length limits | Hold content                         |
| `compositor`       | Captions, labels, grain, storyboard sheet              | Decide what is shown                 |
| `productions/*`    | Shots, words, facts                                    | Hold logic or typed-in sentences     |

`packages/library/test/boundaries.test.ts` enforces this. `film`, `stage`, `assets`, `style` and `episodes` are the older engine behind the two Moon videos. Do not extend them.

## Declare a video

See `productions/padlock`. A shot names a set, a cast, the words it speaks, an opening camera and beats. A beat happens on a `{cue}` marked in the words.

| Verb                                | Does                                                             |
| ----------------------------------- | ---------------------------------------------------------------- |
| `attend(anchor)`                    | Moves focus and the attention light                              |
| `run(control, { to })`              | Works a mechanism to a named position                            |
| `reveal(anchor, { as: 'cutaway' })` | Opens something the way its contract says                        |
| `annotate(anchor, words, { side })` | Labels it. Labels above or below get their own room in the frame |
| `moveCamera(anchor, framing)`       | Travels to a new view                                            |

`act`, `compare`, `observe`, `travel` and `show` are planned, not built.

## Add an asset

One file in `packages/library/blender/library/<kind>/`, published with `@resource(Contract(...))`, with:

- **anchors**: named lists of parts. They follow the parts, so they cannot drift.
- **controls** (`Driver`): 0 to 1, with named positions. `pose(...)` sets them all and must be a pure function.
- **slots**: what each surface is _for_ (`mechanism`, `attention`). The profile decides how it looks.
- **data** and **sources**. A render stops if Blender opens a file nobody declared.

Make impossible states impossible: the padlock's `pose` raises an error if a film tries to open it with the wrong key. Then run `npm run wf resources -- --refresh`.

Code style and where each kind of change goes: `docs/conventions.md`.

## Commands

`resources`, `survey`, `board`, `draft`, `frames`, `final`, `open`, `bench`. Run `npm run wf` for usage.

Plates live in `.wonderframe/`, named by a hash of everything that can change them. A render never deletes one. Any edit inside a profile's Python still re-renders every shot that uses that profile.
