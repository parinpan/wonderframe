# Projects

Each folder is one independent production. It may use anything shared, and nothing from another project.

- `project.json` makes every choice, by name: profile, format, language, renderer, compositor, narrator and reviews. `keywords` lists the names that belong only to it. A test keeps them out of shared code and documents.
- `production.json` declares shots. Words are in `words/<language>.json`. A film has no code, except in its own models.
- Run `npm run wf check <project>` after every edit. It takes under a second.
- Models and sets live in its own `assets/`, described by `npm run wf resources <project> -- --refresh`.
- `CLAUDE.md` gives its purpose, workflow, rules and what the owner has approved.
- If the engine cannot do what it needs, extend the engine in a way any film could use, or solve it here.
