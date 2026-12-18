# Projects

Each folder is one independent production. It may use anything shared, and nothing from another project.

- `project.json` makes every choice, by name: profile, format, language, renderer, compositor, narrator, workflow and reviews. `keywords` lists the names that belong only to it. A test keeps them out of shared code and documents.
- A finished project's `project.json` is a record instead: what it was and what made it. `wf explain` reads it, and nothing is made from it.
- `production.json` declares shots. Words are in `words/<language>.json`. A film has no code, except in its own models.
- Run `npm run wf check <project>` after every edit. It takes under a second.
- Models and sets that only it could want live in its own `resources/`. Any other belongs to a profile or a pack: see "Who owns what" in `docs/architecture.md`.
- `CLAUDE.md` gives only its purpose, its status and what nobody may do, because Claude Code loads it whenever it reads a file nearby. What the film needs goes in `RULES.md`, which `wf explain <project>` lists.
- `production.lock.json` is written by `wf lock <project>`, never by hand. It says exactly what the film is made from, and `wf final` refuses anything else. It is not the owner's approval.
- If the engine cannot do what it needs, extend the engine in a way any film could use, or solve it here.
