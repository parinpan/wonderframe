# Profiles

Each folder is one creative standard, chosen by name in a project's `project.json`. None is the default, and none inherits from another.

- It is a world that any number of films can share: how they look, move and read, and the characters, sets and movements that carry its design. Never one film's words, facts, timing or staging.
- What would work in any world belongs to a pack. The profile dresses it, with `from`. See "Who owns what" in `docs/architecture.md`.
- `profile.json` has every value, except those of its own resources and recipes. Only its `id`, `version`, `status` and `pacing` must be there. A film that needs more is told everything that is missing.
- What each renderer, compositor or narrator needs is under `extensions`, by its id. Code is for recipes and the skin, never for a value.
- `wf check <project> --profile=<name>` says whether a film could be made in it.
- `RULES.md`, `docs/` and `skills/` hold the judgement that numbers cannot. They apply only to films that chose it, so nothing loads them by itself: `wf explain <project>` lists them. `CLAUDE.md` keeps only its status. Never put a skill in `.claude/` here.
- Raise its version, in `profile.json` and `package.json`, when something in it changes. `wf lock` refuses a changed resource until you do.
- To start one, copy `plain`. Then run an existing project with `--profile=<name>`; that writes to its own folder.
