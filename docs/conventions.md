# Code conventions

`npm run check` runs the linters, the type checker and the tests. `npm run format` fixes what can be fixed. What a tool can enforce lives in `biome.json` and `ruff.toml`, not here.

## Every language

- **A file says one thing.** Its first public name is why it exists; helpers sit below what uses them.
- **Names say what things mean**, not how they are stored: `heldWindow`, not `getRange2`.
- **A number with a meaning has a name.** Coordinates in a model may stay in place.
- **Comments say why.** If a comment says what, rename something instead.
- **Frames are whole numbers, and everything is a pure function of the frame.**
- **Refuse early, in plain words.** An error names the shot, says what is wrong and, where possible, what to do.
- **No option, layer or abstraction without a second user.**

## TypeScript

- Data is `readonly`. Anything read from a file or another process goes through a Zod schema.
- A class holds state or a collaborator and has one job. Otherwise write a function.
- An interface belongs to the package that needs it: `core` says what it needs to know about a look, and a profile provides it.
- Run unbounded work through `concurrently`.

## Python

- `engine/shot.py` is the only place that reads the compiler's JSON. Everywhere else uses its dataclasses, in snake_case.
- `engine/files.py` is the only place that writes results, so an interrupted run never leaves half a file.
- A resource publishes a `Contract` and holds its parts as attributes. Building happens in `_build_*`, movement only in `pose`.
- Geometry comes from `engine/geometry.py`, cuts and edges from `engine/cutting.py`, and surfaces from the profile by role.
- A command is a module in `engine` with a `main(job, started)`.

## Where to add things

| To add            | Change                                                                |
| ----------------- | --------------------------------------------------------------------- |
| An asset or a set | One file in `packages/library/blender/library/<kind>/`                |
| A look            | One `profile-*` package                                               |
| A check           | One file in `core/production/checks/`, listed in `survey-review.ts`   |
| A `wf` command    | One entry in `PRODUCTION_COMMANDS`                                    |
| A verb            | `vocabulary.ts`, the action schema and one case in `shot-compiler.ts` |
| A timing curve    | One function and one entry in `EASES`, and its name in the schema     |
| A surface         | A role in `ROLES`, and a material in every profile                    |

## Not covered

`packages/film`, `stage`, `assets`, `style` and `episodes/` made the Moon videos and are kept exactly as they were, so the linters skip them.
