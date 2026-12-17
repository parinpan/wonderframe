# Wonderframe

A video production engine, and the productions made with it. **It has no subject, style or workflow of its own.** Think of a game engine: films use it, and none of them may shape it.

## Four layers

| Layer         | Holds                                                                    | May depend on                     |
| ------------- | ------------------------------------------------------------------------ | --------------------------------- |
| `engine/`     | What a production is, how it compiles, the contracts, the `wf` command   | Nothing here                      |
| `extensions/` | Replaceable parts: renderers, compositors, narrators, reviews, workflows | Engine                            |
| `profiles/`   | A creative world: look, light, pace, type, characters, sets, skills      | Engine, extensions                |
| `projects/`   | One production each: its choices, assets, words, rules and approvals     | Everything except another project |

Nothing depends on a project. `docs/architecture.md` explains why, and `test/architecture.test.ts` fails when it is broken.

## Where does this belong?

Ask who could use it if every film we have made were deleted. Which film it was made for does not matter.

- **Everyone, whatever they make:** engine.
- **Anyone who picks this tool, method or thing, in any look:** an extension.
- **Anyone who wants this world:** a profile, with its characters, sets and movements.
- **Only this film:** its project. When unsure, put it here. Moving up later is easy; moving down is not.

Ask it of each component, not of the whole object: `docs/architecture.md`, "Who owns what".

When something moves up, leave behind the numbers, names and timing that came from one film.

## Before you work

1. Read the `CLAUDE.md` of the project: its status, and what nobody may do to it.
2. Run `npm run wf explain <project>`. It lists every rule, skill, value and default that applies, and where each comes from.
3. Read the rules and skills it lists, such as each `RULES.md`. Nothing loads those by itself. **Never bring a rule, look or habit from a project or profile that it does not list.**
4. A new project chooses everything in `project.json`. If the owner has not named a profile, ask. There is no default.

## Rules for every layer

- **State every choice.** A missing choice is an error. A shared default needs a written reason and the owner's approval, and a final refuses one without.
- **Use mature tools** (Blender, Remotion, Zod, npm) before writing code. No abstraction without a second user, unless the owner asked for the proof.
- **Every frame is a pure function of its number.** No clocks, unseeded randomness or simulation state.
- **Measure performance** with `wf bench`, before and after. Record a design choice with its numbers in `docs/decisions/`.
- **Fix the layer at fault**, add the check that would have caught it, and record it: shared lessons in `docs/lessons.md`, others with their owner.
- **Only `wf final` makes a final,** from exactly what is locked and committed. Once the owner has approved a film, lock it again only after they agree.
- **Never weaken a boundary test to get something through.** Never commit with `--no-verify`.

## Guardrails

- The engine knows no subject, style, renderer or film. One film never affects another, a profile or shared code.
- An ordinary film needs no code. A new ability plugs in through an existing contract.
- Every boundary has a test that also catches a planted mistake. `docs/architecture.md` lists them, and `test/proofs/` holds the permanent ones.
- A breaking change to a contract migrates every user in the same commit, and leaves a decision record.
- Compiling, rendering or passing is not "done". Look at the frames, and say what was not verified.

**To change the framework, follow the `wf-develop` skill.** It has the loop, the questions and the report.

## The owner's rules

- Only the owner's own words in chat can make something `approved`. Show a new look before animating it, and a draft before a final.
- Finished films are never regenerated or edited. Each such project says how to verify it.
- Recording a voice costs money: ask first. Ask before any download, with its name, source and size.
- Original work only: never another studio's characters, palette or layouts.
- Real people: public figures in their public role, clearly not photographic, doing documented things and speaking sourced quotes, never in a copied voice, never sexual or degrading. The owner approves each likeness.
- Never open or print `.env`. Commit only when asked, and never push.

## Practical

- `npm run check` lints, type-checks and tests everything but finished films, so it passes on any clean checkout. `npm run check:productions` compares finished films with their checksums. The pre-commit hook runs both here. `npm run check:full` adds the proofs that render, and no step is complete without it. `npm run format` fixes formatting. Read `docs/conventions.md` before writing code.
- `npm run wf` lists the commands. Each takes a project.
- **Look at the work.** A successful render is not a finished film. Open it at full size and in motion, say what is wrong before saying it is done, and say what you could not judge, such as sound.
