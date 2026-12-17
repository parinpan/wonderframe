# 14. A final is only what was locked

**Before:** a final was whatever the files said at that moment. Nobody could tell later what it was made from, and a shared change could alter a film unseen.

**Now:** `wf lock` writes down exactly what a film is made from. `wf final` makes nothing else, and leaves a receipt with the commit beside each file. `wf explain` says where every value comes from.

- **The engine asks, and the parts answer.** A renderer and a compositor each have one optional method, `madeFrom`: what they were told, the hash of each file, and the version of each tool. The engine hashes the rest itself. One that cannot answer still makes drafts, but no finals.
- **The compiled result is hashed, not the engine.** So an engine edit counts exactly when it changes a frame, a word or a label. Whatever draws is hashed as files, because only drawing could prove that an edit did nothing.
- **A compositor is given only what a lock covers.** It used to get the whole profile. Now it gets type, colours, format and volume, so a skin cannot lean on something that nobody would notice changing.
- **Versions are for people.** The lock notes them, and compares only those of tools. They matter in one place: `wf lock` refuses a shared thing that changed under the same version.
- **It is checked twice,** before drawing and before publishing. The second time also compares when each file of ours was last written, and which file it is, so that an edit which was undone during the render is noticed. Not when anything about it changed: serving a picture links it, and a link counts as a change.
- **Only from this checkout.** `wf lock` and `wf final` refuse when our packages would be loaded from another, as happens in a Git worktree without its own `node_modules`, and when Git ignores a file in a folder that the film is worked out from.

## Considered

- **Asking the bundler which files are in the page.** It knows best, but takes seconds. Following imports takes 0.07 s, and gave the same list as esbuild for both looks, file by file. It reads the forms that a bundler follows, comments removed first, and a test lists them. Code that builds a name to import while it runs would escape it, and nothing of ours does.
- **A hash of whole package folders.** Simple, and any new light would unlock every film.
- **The commit inside the lock.** A lock cannot name the commit that will hold it. So the receipt does.
- **Locks for films that a profile keeps.** Nobody delivers those. They can have one like any other.

## Rules that nothing loads by itself

Claude Code reads a `CLAUDE.md` whenever it opens a file beside it. After work on two films, the rules of both applied. Each now keeps its status and prohibitions there, and the rest in `RULES.md`, which `wf explain` lists for that film only. The skills of a profile moved out of `.claude/` for the same reason.

## Limits

- Two renders of the same code differ by noise. "The same film" means the same inputs, and pictures at 60 dB or better.
- A final needs everything in the packages it uses to be committed, also what this film does not use. Telling them apart would need the lock to list what it did not read.
- The family that the type names is hashed where it comes from the operating system, and not kept. Another Mac with other fonts is told so, and must get them itself. A letter missing from it falls back to another font of the computer, which is not hashed.
- Only the half of the compositor that shapes a final is hashed. Two lists in it name the rest, and a test fails when a new file is on neither.
- Any commit during a long render discards it, also one that changes nothing the film uses. Telling them apart is possible, and has not been needed.
- The versions of Node and macOS are on the receipt and do not refuse. Neither draws anything by itself.
