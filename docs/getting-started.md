# Getting started

You need Node 24 or newer, and `uv` for the Python linter. Only macOS has been tested. Extensions may need more: see their READMEs.

```bash
npm install
```

This also turns on the pre-commit hook. Then look at what is here:

```bash
npm run check
```

```bash
npm run wf
```

Keys and machine settings go in `.env`; copy `.env.example`. It is only needed by the extensions that mention it there.

## When something fails

- **"it does not choose a …"**: `project.ts` leaves something open. Nothing is assumed.
- **"does not say how it looks in …"**: the profile has no entry in `looks` for that renderer or compositor.
- **"changed since it was last described"**: run `npm run wf resources <project> -- --refresh`.
- **"would lose its voice"**: words changed after they were recorded. `wf narrate <project>` lists them.
- **"changed after they were timed"**: the saved narration belongs to other words.
