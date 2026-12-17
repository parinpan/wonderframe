# Projects

Each folder is one independent production. It may use anything shared, and nothing from another project.

- `project.ts` makes every choice: profile, format, language, renderer, compositor, narrator, assets and reviews.
- `production.ts` declares shots. Words are in `words/<language>.json`. Neither holds logic.
- Models and sets live in its own `assets/`, described by `npm run wf resources <project> -- --refresh`.
- `CLAUDE.md` gives its purpose, workflow, rules and what the owner has approved.
- `keywords` in `package.json` lists the names that belong only to it. A test keeps them out of shared code and documents.
- If the engine cannot do what it needs, extend the engine in a way any film could use, or solve it here.
