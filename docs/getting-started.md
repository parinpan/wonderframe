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

- **"it does not choose a …"**: `project.json` leaves something open. Nothing is assumed.
- **"there is no … called …"**: `project.json` names a part that is not in `extensions/` or `profiles/`. The message lists what is.
- **"says nothing about …"**: the film needs a part that its profile leaves out, such as labels, or a renderer it was not written for.
- **"has no surface …"**, or light, guide, framing or creep: the film asks this look for a name that it does not have. The message lists those it has.
- **"is not what its definition says"**: a resource was built with other parts, marks, controls or surfaces than its `resource.json` promises. Correct whichever is wrong.
- **"cannot be a final yet"**: the film is not exactly what was locked and committed, or leans on a default that nobody approved. The message lists what differs. `docs/engine.md`, "Lock it, and make the final".
- **"is still …; raise its version"**: a pack or profile changed something this film uses. Raise its version in `package.json`, and for a profile in `profile.json` too.
- **"would lose its voice"**: words changed after they were recorded. `wf narrate <project>` lists them.
- **"changed after they were timed"**: the saved narration belongs to other words.
- **"is finished, so nothing is made from it"**: the project delivered its films, and they may never change. `wf explain <project>` says what it was and what made it, and `wf verify <project>` that it is as it was.
