# Architecture

Wonderframe is built like a game engine. The engine plays productions; it does not know any.

```
projects ──▶ profiles ──▶ extensions ──▶ engine
   └──────────────┴───────────────┴──────────▲
```

Arrows show what may depend on what. Nothing points at a project.

## What happens when you run a command

1. `wf` reads `projects/<id>/project.json` and looks up each choice by name. A missing choice, or a name that does not exist, stops it.
2. The film's `overrides` adjust its own copy of the profile, and `fitProfile` fits that to the chosen format. Sizes scale with the picture.
3. The project starts its renderer and compositor. Each reads what the profile says about it under `extensions`, which the engine passes on unread.
4. Each layer of a shot is opened by its kind. The compiler turns shots, words and timing into a plan of plain data, with a value for everything that moves on every frame. Nothing after it decides when anything happens in a scene; a skin only times how words enter and leave.
5. The project's reviews examine the plan, and each layer's renderer surveys it: where is everything, how big, how hidden? The engine adds what layers hide from each other. The profile's `standards` decide what is good enough.
6. The renderers draw what has to be drawn, and the compositor plays every layer and finishes the film through the profile's skin.

A finished project's `project.json` is a record instead: what it was, what made it, and where each of its films was declared. `wf explain` reads it, `wf verify` checks it and every file it delivered, and every other command refuses it.

## The contracts

They are in `engine/core/src/extensions.ts`, those for movement in `action.ts`, for layers in `layer-kind.ts`, and for resources in `resource.ts`.

| Contract     | Job                                      | Optional parts                                    |
| ------------ | ---------------------------------------- | ------------------------------------------------- |
| `Renderer`   | Plans to sources, and surveys            | What it made before, places to follow, time, save |
| `Compositor` | Layers, words and sound to a film        | A preview that changes while it plays             |
| `Narrator`   | Text to audio, with a time per letter    |                                                   |
| `Review`     | A standard that can stop a film          |                                                   |
| `Resource`   | What something is, whoever draws it      | `fits`, `from`, `contains`, controls, options     |
| `Pack`       | Resources, meanings, movements, layers   | Every one of them                                 |
| `Profile`    | `profile.json`: values, and recipes      | All but its name, version, status and pacing      |
| `Format`     | Picture size, frame rate and safe area   |                                                   |
| `Verb`       | What an action writes to the score       |                                                   |
| `LayerKind`  | One kind of picture, from data to source | A pen for its verbs, film files, a thing alone    |

A workflow is an extension made of skills. A project names it with `"workflow"`.

## Who owns what

For each component, not for each object, the first "yes" decides:

| Ask                                                                             | Owner       |
| ------------------------------------------------------------------------------- | ----------- |
| Is it one film's words, facts, timing, staging or odd movement?                 | The project |
| Does it carry one world's design or acting?                                     | The profile |
| Would it work in any world, and ask for its surfaces only by what they are for? | A pack      |
| Is it production machinery with no subject?                                     | The engine  |

So a planet may be three things: its measured shape in a pack, its enamel in a profile, and its speed in a film. Which film something was made for does not matter.

## Isolation

- **Choice:** a name is a folder, such as `extensions/renderer-<name>`. Only what a film names is looked up, so a large library costs nothing.
- **Files:** each project has its own `.wonderframe/<id>/` and `out/<id>/`. Another look goes to `out/<id>/as-<profile>/`.
- **Cache:** a picture's key covers the code, look and data that can change it, and nothing else.
- **Benchmarks:** kept per project and per profile, because neither can be compared with another.

## What keeps it this way

| Rule                                                                                                              | Enforced by                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Packages depend only downwards, and never in a circle. A pack may also build on packs, a renderer or a compositor | `test/architecture.test.ts`, on manifests                                                                                                   |
| Code imports only what its manifest declares                                                                      | Biome `noUndeclaredDependencies`, and a test for Python                                                                                     |
| Shared code and documents name no project or profile                                                              | A test that reads the names from the projects themselves                                                                                    |
| The engine and extensions hold no colour                                                                          | `test/architecture.test.ts`                                                                                                                 |
| The engine works with parts it has never seen                                                                     | `engine/cli/test/studio.test.ts`, on invented stand-ins                                                                                     |
| The engine computes; renderers, compositors and skins only play                                                   | `test/architecture.test.ts`, on what drawing code may call                                                                                  |
| Every profile is valid by itself, and inherits from no other                                                      | `test/architecture.test.ts`                                                                                                                 |
| Nothing new appears outside the four layers                                                                       | `test/architecture.test.ts`                                                                                                                 |
| Finished films never change                                                                                       | `npm run check:productions`, `engine/cli/test/protected-files.test.ts`, read-only folders                                                   |
| A finished film says what it was and what made it, after that engine is gone, and nothing is made from it         | `wf verify`, `test/architecture.test.ts` and `engine/cli/test/finished-project.test.ts`                                                     |
| No tool rewrites what a finished film keeps: its `biome.json` turns the formatter and linter off                  | `test/architecture.test.ts`, and the record's checksums                                                                                     |
| The core names no verb, curve or kind of layer, not even the engine's own                                         | `test/architecture.test.ts`                                                                                                                 |
| The rest of the engine knows no kind of layer by name either                                                      | `test/architecture.test.ts`                                                                                                                 |
| A resource names every other resource its drawing code imports, as it decides which previews an edit makes old    | `test/architecture.test.ts`                                                                                                                 |
| A movement or a player depends only on its frame                                                                  | Every shot is worked out twice, in opposite orders; a test reads the source for clocks, files, dice and memory; proof 8, on finished frames |
| A film is data, also one that a profile keeps to show itself                                                      | `test/architecture.test.ts`, for finished ones too. It finds code anywhere but in its own resources, verbs and curves                       |
| A film is exported only in its own look                                                                           | `engine/cli/test/commands.test.ts`                                                                                                          |
| What an owner draws with is right where only Blender can tell                                                     | `test/blender.slow.ts`, with the checks that each owner keeps in `test/blender/`                                                            |
| What a resource promises is what is built                                                                         | Every renderer, each time it builds one                                                                                                     |
| A claim to mean something is measured                                                                             | Storyboards, surveys, drafts, finals and the preview build it alone. `wf check` draws nothing: it says what was found, or "not measured"    |
| Python of a resource or a look stays at home                                                                      | `test/architecture.test.ts`, and `ledger.py`, which watches every file that Blender opens                                                   |
| Numbers that make pictures are in one table, in a look or in a resource                                           | `test/architecture.test.ts`. In `marks.tsx`, `storyboard.tsx`, the engine's curves, and for whether a reason is good, it is judgement       |
| A shared default has a reason, and a final waits for its approval                                                 | The schema, and `wf final`                                                                                                                  |
| A final is made of exactly what is locked and committed                                                           | `wf final`, before it draws and again before it publishes; `engine/cli/test/finals.test.ts`, and proof 16 with real commands                |
| A shared thing that changed has another version                                                                   | `wf lock` refuses; a test that a profile says one version                                                                                   |
| Rules of one film or look do not reach another                                                                    | `test/architecture.test.ts`: instructions that load by themselves are short, and name `wf explain`                                          |
| A film names everything it uses                                                                                   | The resolver finds nothing else; proofs 2 and 15                                                                                            |
| None of this is skipped                                                                                           | The pre-commit hook runs both checks, and says so when it skips finished films. Proofs that render run only in `check:full`                 |

## The proofs

Permanent, in `test/proofs/`, except 13, which is `npm run check:productions` with the tests of finished films, and a restore from storage apart from this computer, done by hand and reported. Each also catches a mistake planted for it. Files ending in `.slow.ts` render, and run in `npm run check:full`.

| #   | Proof                                 | Status                                                                                             |
| --- | ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | The engine alone                      | passed                                                                                             |
| 2   | Remove any profile, pack or extension | passed                                                                                             |
| 3   | Replace the renderer                  | passed                                                                                             |
| 4   | Add behaviours from outside           | passed, in both renderers                                                                          |
| 5   | Add a medium from outside             | passed                                                                                             |
| 6   | Profiles side by side                 | passed                                                                                             |
| 7   | Switch between projects               | passed, for locks too                                                                              |
| 8   | Any order of drawing                  | passed, for Blender and for finished frames with a layer drawn live                                |
| 9   | A cache that breaks                   | passed. Finals that change while they are drawn: proof 16                                          |
| 10  | Only what changed                     | passed, for locks too                                                                              |
| 11  | Films with no code                    | passed: words and a drawing, on finished frames; and each film a profile keeps, with its character |
| 12  | Change a shared default               | passed                                                                                             |
| 13  | Finished films are safe               | passed: restored offline from storage apart from this computer, and from this computer             |
| 14  | Budgets                               | partly verified: measured with fur and large maps too. The owner has not confirmed the objectives  |
| 15  | Films that share a profile            | passed                                                                                             |
| 16  | A final is only what is locked        | passed, with real commands in a repository of its own                                              |

A test cannot recognise every stylistic habit. The question in `CLAUDE.md`, "Where does this belong?", covers the rest.
