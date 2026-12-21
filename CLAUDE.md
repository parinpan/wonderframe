# Wonderframe

A video production engine and the productions made with it. It has no subject, style or workflow of its own.

## Layers

| Layer       | Holds                                                             | May depend on                |
| ----------- | ----------------------------------------------------------------- | ---------------------------- |
| `engine/`   | Contracts, the resolver and compiler, the `wf` command            | npm packages                 |
| `library/`  | Reusable assets and capabilities, under ids that name no consumer | Engine                       |
| `profiles/` | Creative worlds: choices only                                     | Engine and library ids       |
| `projects/` | One production each                                               | Engine, library, its profile |
| `infra/`    | The provider                                                      | Engine types                 |

Where does something belong? Ask who could use it if every production were deleted.

## Rules

- State every choice. There are no defaults for a creative one.
- Every frame is a pure function of its number.
- Nothing renders here: no renderer, encoder or media write.
- Every test that makes a file or a repository uses `test/support/workdir.ts`.
- Never weaken a boundary test. Never commit with `--no-verify`. Commit only when asked. Never push.

## The owner's rules

- Only the owner's own words can approve something, with `wf approve` in their own terminal.
- Ask before any download, with its name, source and size. Ask before anything that costs money.
- Original work only. Real people: public figures, clearly not photographic, sourced quotes, the owner approves each.
- Never open or print `.env` or credential files.

## Paid commands

None exist yet. From M1, `render`, `still`, `image`, `x1`, `resolve` and `narrate` cost money and always prompt.

`docs/commands.md` lists the commands. `npm run check` lints, types and tests. The scanner: `node tools/gitleaks.mjs install`.
