# Extensions

Each folder is one replaceable part. Deleting any of them must break only the projects that chose it.

- It meets a contract in `engine/core/src/extensions.ts`, or brings a workflow as skills.
- It never names a profile or a project, and never depends on another extension.
- It takes every artistic value from a profile, through `looks['<its id>']`, and refuses plainly if that is missing. No fallbacks.
- Skills and documentation for a tool live in its folder.
- To add one: a package named `@wonderframe/<kind>-<name>`, a factory function, and a test that needs no project.
