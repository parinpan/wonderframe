# Extensions

Each folder is one replaceable part. Deleting any of them must break only the projects that chose it.

- It meets a contract in `engine/core/src/extensions.ts`, or brings a workflow as skills.
- Or it is a pack, `pack-<name>`: verbs, phrases, curves and kinds of layer with their players, listed under `wonderframe` in its `package.json`. See `docs/engine.md`.
- It never names a profile or a project.
- It depends on no other extension, so that each can be replaced. Only a pack may: on other packs, and on a renderer or compositor it draws with. It declares them, and never in a circle.
- It takes every artistic value from a profile, through `looks['<its id>']`, and refuses plainly if that is missing. No fallbacks.
- Skills and documentation for a tool live in its folder.
- To add one: a folder named `<kind>-<name>` whose package exports the part by default, and a test that needs no project.
