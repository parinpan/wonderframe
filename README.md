# Wonderframe

**The world, one frame at a time.**

A local-first video production engine. A production declares what happens, chooses how it is made, and the engine compiles it, checks it through the camera, renders it and finishes it. The engine has no subject and no style.

```bash
npm install
```

```bash
npm run wf
```

| Folder                      | Holds                                                                   |
| --------------------------- | ----------------------------------------------------------------------- |
| [`engine/`](engine)         | Contracts, compiler, checks and the `wf` command                        |
| [`extensions/`](extensions) | Replaceable renderers, compositors, narrators, formats, reviews, skills |
| [`profiles/`](profiles)     | Creative standards that a project chooses by name                       |
| [`projects/`](projects)     | Independent productions                                                 |

- [Getting started](docs/getting-started.md)
- [Using the engine](docs/engine.md)
- [Architecture](docs/architecture.md), and [why it is like this](docs/decisions/005-four-layers.md)
- [Code conventions](docs/conventions.md)

Credits and licences for tools, fonts and data are with the extension, profile or project that uses them.
