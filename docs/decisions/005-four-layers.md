# 5. Four layers, and every choice explicit

**Before:** the first films had become the engine. The core validated one look's settings, the command line always loaded one profile, captions and clarity limits were constants, the fact check could not be turned off, the voice came from a style file, and the repository's rules described one puppet world. A second kind of film would have had to undo all of it.

**Now:** `engine`, `extensions`, `profiles` and `projects`, with dependencies in one direction only. See `docs/architecture.md`.

## What others do

- **[Unreal modules](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules):** a project may depend on the engine, never the reverse, and the engine builds without any project. We test ours with invented stand-ins for the same reason.
- **[ESLint's flat configuration](https://eslint.org/docs/v9.x/use/configure/migration-guide):** plugins are imported as objects instead of being found by name. `project.ts` does the same, so there is no registry, no search order and no hidden default.
- **[Biome](https://biomejs.dev/linter/rules/noUndeclaredDependencies)** checks that code imports only what its package declares. With npm workspaces, that makes manifests the single description of the architecture.
- **[Claude Code in large repositories](https://code.claude.com/docs/en/large-codebases):** a short `CLAUDE.md` at the root, and nested ones that load where they apply. That keeps one profile's taste out of another project's session.

## Considered

- **A plugin registry, or choosing parts by name in JSON.** It needs discovery code, and mistakes appear only when it runs.
- **Profiles that inherit from a base profile.** Shorter, but the base becomes a hidden default. Each profile states every value instead; that is about 60 lines.
- **dependency-cruiser or Nx for boundaries.** The first needs the JavaScript API that TypeScript 7 no longer has. The second brings a build system to enforce one rule. A test of about 150 lines reads the manifests and can also check names and Python.
- **Keeping a shared library of assets.** It held one film's lock and workshop. Assets belong to the project that made them, and become an extension when a second one needs them.

## Measured, 17 December 2026

| Check                                                 | Result                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| Compiled plan of the existing film                    | Identical except for where two Python modules now live                  |
| Three full-quality plates, before and after           | 66.5 to 66.9 dB; the same code rendered twice differs by as much        |
| Three finished frames with captions, labels and grain | 66.1 to 67.0 dB                                                         |
| The same film in a second profile                     | No change to the project; the checks found a label problem in that look |
| Final frames, 9 paired runs on battery                | 6.59 s on average, against 6.67 s before                                |

**Cost:** a project needs a `project.ts` of about 25 lines, and a profile must state values it does not care about.

## Reversed since

The four layers stand. Four choices made here do not, and each was reversed on purpose:

| Decided here                                                        | Now                                                                                                                                                                                               | Why                                                                                                                                             | By     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Names are checked by the compiler: `project.ts` imports each choice | A film is JSON, and names each choice. `wf check` finds a wrong name, and an editor completes names from a schema it writes                                                                       | A film should need no code, no package and no install. A misspelling is now found in under a second instead of as it is typed                   | 8      |
| Parts are never chosen by name in data                              | A film names its profile, renderer, packs, verbs and curves. They are found by reading manifests, which runs no code                                                                              | Only names let one film be made in another look, and let a film use a movement nobody wrote for it. Mistakes are found before a renderer starts | 8, 9   |
| No shared library of assets                                         | Packs of resources, which any film or look may use, and resources owned by a profile                                                                                                              | Ownership goes by who could use a thing, not by where it was made. A pack has no look of its own, which was the danger                          | 12, 13 |
| Each profile states every value                                     | A profile must state only its name, version, status and pacing. A film needs only what its shots use. A shared default may exist, with a reason, and a final waits for the owner's approval of it | Stating every value made a profile describe things it never draws. Leaving one out is still an error wherever a film needs it                   | 12     |

**Limits:** a shot still needs a set, and the survey measures three-dimensional scenes. A renderer for flat graphics can meet the contract but would have to answer those questions its own way.
