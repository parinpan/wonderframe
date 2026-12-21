# Architecture

The layers are in `CLAUDE.md`. `test/architecture.test.ts` fails when one is broken, and each rule has a planted
mistake that must make it fail.

- A provider is a folder named in `package.json` (`wonderframe.provider`). The engine never imports it by name.
- A capability declares its settings and turns a compiled plan into work units.
- Values resolve by rank: 1 the manifest's default, 2 the variant, 3 the profile, 4 the project, 5 the shot.
- Composition of components, sockets and slots arrives in M2; until then `wf` refuses it.
