# Profiles

Each folder is one creative standard, chosen by name in a project's `project.json`. None is the default, and none inherits from another.

- It says how a film looks, moves and reads, never what it is about. No subjects, scripts or assets.
- `profile.json` has every value. Only its `id`, `version`, `status` and `pacing` must be there. A film that needs more is told everything that is missing.
- What each renderer, compositor or narrator needs is under `extensions`, by its id. Code is for recipes and the skin, never for a value.
- `wf check <project> --profile=<name>` says whether a film could be made in it.
- Its `docs/` and `.claude/skills/` hold the judgement that numbers cannot. They apply only to projects that chose it.
- To start one, copy `plain`. Then run an existing project with `--profile=<name>`; that writes to its own folder.
