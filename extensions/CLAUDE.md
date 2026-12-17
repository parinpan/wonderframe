# Extensions

Each folder is one replaceable part. Deleting any of them must break only the projects that chose it.

- It meets a contract in `engine/core/src/extensions.ts`, or brings a workflow as skills.
- Or it is a pack, `pack-<name>`: resources, meanings, verbs, phrases, curves and kinds of layer with their players, listed under `wonderframe` in its `package.json`. See `docs/engine.md`.
- It never names a profile or a project.
- It depends on no other extension, so that each can be replaced. Only a pack may: on other packs, and on a renderer or compositor it draws with. It declares them, and never in a circle.
- It takes every artistic value from a profile, under `extensions` in `profile.json`, by its own id. It reads that with `partOf`, which refuses plainly if it is missing or wrong. No fallbacks.
- A number that a viewer could call a choice is an artistic value. Other numbers go in one table, `values`, each technical or tuning, with its reason.
- Skills and documentation for a tool live in its folder.
- To add one: a folder named `<kind>-<name>` whose package exports the part by default, and a test that needs no project. What only Blender can tell is checked in `test/blender/*.py`, by functions called `check_…`.
