# Profiles

Each folder is one creative standard, chosen by name in a project's `project.json`. None is the default, and none inherits from another.

- It says how a film looks, moves and reads, never what it is about. No subjects, scripts or assets.
- `src/index.ts` states every value in `ProfileSchema`. Each renderer or compositor it supports gets an entry in `looks`.
- It must answer every role its projects ask for, or refuse with a plain message.
- Its `docs/` and `.claude/skills/` hold the judgement that numbers cannot. They apply only to projects that chose it.
- To start one, copy `plain`. Then run an existing project with `--profile=<name>`; that writes to its own folder.
