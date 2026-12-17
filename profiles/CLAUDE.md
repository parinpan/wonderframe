# Profiles

Each folder is one creative standard, chosen by name in a project's `project.json`. None is the default, and none inherits from another.

- It is a world that any number of films can share: how they look, move and read, and the characters, sets and movements that carry its design. Never one film's words, facts, timing or staging.
- What would work in any world belongs to a pack. The profile dresses it, with `from`. See "Who owns what" in `docs/architecture.md`.
- `profile.json` has every value, except those of its own resources and recipes. Only its `id`, `version`, `status` and `pacing` must be there. A film that needs more is told everything that is missing.
- What each renderer, compositor or narrator needs is under `extensions`, by its id. Code is for recipes and the skin, never for a value.
- `wf check <project> --profile=<name>` says whether a film could be made in it.
- Its `docs/` and `.claude/skills/` hold the judgement that numbers cannot. They apply only to projects that chose it.
- To start one, copy `plain`. Then run an existing project with `--profile=<name>`; that writes to its own folder.
