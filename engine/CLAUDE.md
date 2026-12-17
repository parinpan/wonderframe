# Engine

The contracts and the machinery. It must build and pass its tests with `extensions/`, `profiles/` and `projects/` deleted.

- `core` is pure data and arithmetic. It runs in a browser: no files, no processes, no clock.
- `cli` runs whatever a project chose. It imports no extension and no profile.
- No taste here. A size, colour, pace, threshold or limit that a viewer would notice belongs in `ProfileSchema`, a picture size in `Format`.
- No subject here either. Tests use invented ones (`cli/test/support/stand-ins.ts`).
- A new field on a contract must make sense for a renderer, or a film, that does not exist yet.
