# Code conventions

`npm run check` runs the linters, the type checker and the tests. `npm run format` fixes what can be fixed. What a tool can enforce lives in `biome.json` and `ruff.toml`, not here.

## Every language

- **A file says one thing.** Its first public name is why it exists; helpers sit below what uses them.
- **Names say what things mean**, not how they are stored: `heldWindow`, not `getRange2`.
- **A number with a meaning has a name.** Coordinates in a model may stay in place.
- **Comments say why.** If a comment says what, rename something instead.
- **Frames are whole numbers, and everything is a pure function of the frame.**
- **Refuse early, in plain words.** An error names the shot, says what is wrong and, where possible, what to do.
- **No option, layer or abstraction without a second user,** unless the owner asked for the proof.

## TypeScript

- Data is `readonly`. Anything read from a file or another process goes through a Zod schema.
- A class holds state or a collaborator and has one job. Otherwise write a function.
- An interface belongs to the package that needs it: `core` says what it needs from a renderer, and an extension provides it.
- Run unbounded work through `concurrently`.

## Python

- It runs inside Blender. Conventions for the renderer's own code are in its README.
- A resource imports `engine`, itself, and resources of packs its owner declares. A look imports `engine` and itself.
- No number in the renderer outside `engine/values.py`, where each is technical or tuning.
- Every public thing has a docstring, and every signature has types.

## Where to add things

| To add                    | Change                                                                     |
| ------------------------- | -------------------------------------------------------------------------- |
| A film                    | A folder in `projects/`                                                    |
| An asset or a set         | A folder in `resources/` of whoever owns it. See `architecture.md`         |
| A look                    | A `profile.json` in a folder in `profiles/`, and its recipes               |
| A tool, voice or workflow | A folder in `extensions/`                                                  |
| A picture size            | A JSON file in a `formats-<name>` extension                                |
| A check on clarity        | A file in `engine/core/src/checks/`, with its threshold in `ProfileSchema` |
| A check on content        | A `Review`, in an extension                                                |
| A `wf` command            | An entry in `COMMANDS`                                                     |
| A movement                | A verb, phrase or curve in a pack, a profile or one film. See `engine.md`  |
| A kind of picture         | A kind of layer in a pack. See `engine.md`                                 |
