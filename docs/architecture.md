# Architecture

Wonderframe is built like a game engine. The engine plays productions; it does not know any.

```
projects ──▶ profiles ──▶ extensions ──▶ engine
   └──────────────┴───────────────┴──────────▲
```

Arrows show what may depend on what. Nothing points at a project.

## What happens when you run a command

1. `wf` reads `projects/<id>/project.json` and looks up each choice by name. A missing choice, or a name that does not exist, stops it.
2. `fitProfile` fits the chosen profile to the chosen format. Sizes scale with the picture.
3. The project starts its renderer and compositor. Each reads its own entry in the profile's `looks`, which the engine passes on unread.
4. The compiler turns shots, words and timing into a plan of plain data, with a value for everything that moves on every frame. Nothing after it decides when anything happens in a scene; a skin only times how words enter and leave.
5. The project's reviews examine the plan, and the renderer surveys it: where is everything, how big, how hidden? The profile's `standards` decide what is good enough.
6. The renderer makes plates, and the compositor finishes the film through the profile's skin.

## The contracts

They are in `engine/core/src/extensions.ts`, and those for movement in `action.ts`.

| Contract     | Job                                    | Optional parts                                       |
| ------------ | -------------------------------------- | ---------------------------------------------------- |
| `Renderer`   | Plans to plates, and surveys           | Measure places for followers, time frames, save shot |
| `Compositor` | Plates, words and sound to a film      | Interactive preview                                  |
| `Narrator`   | Text to audio, with a time per letter  |                                                      |
| `Review`     | A standard that can stop a film        |                                                      |
| `AssetPack`  | A folder of resources with contracts   |                                                      |
| `Profile`    | Every creative value, and the `looks`  |                                                      |
| `Format`     | Picture size, frame rate and safe area |                                                      |
| `Verb`       | What an action writes to the score     |                                                      |

A workflow is an extension made of skills. A project names it in its `CLAUDE.md`.

## Isolation

- **Choice:** a name is a folder, such as `extensions/renderer-<name>`. Only what a film names is looked up, so a large library costs nothing.
- **Files:** each project has its own `.wonderframe/<id>/` and `out/<id>/`. Another look goes to `out/<id>/as-<profile>/`.
- **Cache:** a plate's key covers the code, look and data that can change it, and nothing else.
- **Benchmarks:** kept per project and per profile, because neither can be compared with another.

## What keeps it this way

| Rule                                                            | Enforced by                                                                                                                 |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Packages depend only downwards                                  | `test/architecture.test.ts`, on manifests                                                                                   |
| Code imports only what its manifest declares                    | Biome `noUndeclaredDependencies`, and a test for Python                                                                     |
| Shared code and documents name no project or profile            | A test that reads the names from the projects themselves                                                                    |
| The engine and extensions hold no colour                        | `test/architecture.test.ts`                                                                                                 |
| The engine works with parts it has never seen                   | `engine/cli/test/studio.test.ts`, on invented stand-ins                                                                     |
| The engine computes; renderers, compositors and skins only play | `test/architecture.test.ts`, on what drawing code may call                                                                  |
| Every profile is complete and independent                       | `test/architecture.test.ts`                                                                                                 |
| Nothing new appears outside the four layers                     | `test/architecture.test.ts`                                                                                                 |
| Finished films never change                                     | `npm run check:productions`, `engine/cli/test/protected-files.test.ts`, read-only folders                                   |
| The core names no verb or curve, not even the engine's own      | `test/architecture.test.ts`                                                                                                 |
| A movement depends only on its frame                            | Every shot is worked out twice, in opposite orders; a test reads the source for clocks, files and dice                      |
| A film is data                                                  | `test/architecture.test.ts`, which finds code anywhere but in its own assets, verbs and curves                              |
| A film is exported only in its own look                         | `engine/cli/test/commands.test.ts`                                                                                          |
| None of this is skipped                                         | The pre-commit hook runs both checks, and says so when it skips finished films. Proofs that render run only in `check:full` |

## The proofs

Permanent, in `test/proofs/`. Each also catches a mistake planted for it. Files ending in `.slow.ts` render, and run in `npm run check:full`.

| #   | Proof                                 | Status                                                          |
| --- | ------------------------------------- | --------------------------------------------------------------- |
| 1   | The engine alone                      | passed                                                          |
| 2   | Remove any profile, pack or extension | deferred to step 4                                              |
| 3   | Replace the renderer                  | deferred to step 4                                              |
| 4   | Add behaviours from outside           | partly verified: in Blender. In a second renderer: step 4       |
| 5   | Add a medium from outside             | deferred to step 3                                              |
| 6   | Profiles side by side                 | deferred to step 4                                              |
| 7   | Switch between projects               | passed                                                          |
| 8   | Any order of drawing                  | partly verified: Blender frames, not yet finished frames        |
| 9   | A cache that breaks                   | passed; a final checked against its lock: step 6                |
| 10  | Only what changed                     | deferred to step 4                                              |
| 11  | Films with no code                    | deferred to steps 4 and 7                                       |
| 12  | Change a shared default               | deferred to step 4                                              |
| 13  | Finished films are safe               | passed, with a local restore. From independent storage: step 10 |
| 14  | Budgets                               | deferred to step 4                                              |
| 15  | Films that share a profile            | deferred to step 4                                              |

A test cannot recognise every stylistic habit. The question in `CLAUDE.md`, "Where does this belong?", covers the rest.
