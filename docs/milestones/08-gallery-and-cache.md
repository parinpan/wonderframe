# Step 8: a gallery of what changed, and a cache that can be trimmed

**Built:** `wf gallery <project> framing=<name> light=<name> [owners]` draws every resource a film may use, alone and in its look, and writes one local page whose pictures load as it is scrolled. Only previews whose key changed are drawn. `wf cache` says what each film's cache holds, and `wf cache --keep=20GB` drops what was used longest ago, across every film, never what is being made and never stills or saved shots. Decision 016 has the reasons.

**Work stops here,** for the owner to say whether step 9 may begin.

## How it works

- **A preview is a shot of one thing alone,** made by the kind of layer that shows it. `LayerKind` gained an optional `alone`, and the stage's is in `engine/standard`. The engine names no kind of layer, and a new test fails if it does.
- **A thing starts as the film first shows it.** Where the film starts a control, the preview starts it there. Where nothing does, the preview is not drawn, and the page says why.
- **A preview's key** hashes the files of its resource and of everything it dresses, contains or uses, every package the film is made with, the lockfile, the film's choices and the shot. File hashes are reused while a file's time, identity and size are the same.
- **Drawn together, by the film's own studio,** one still from the middle of each shot, at draft quality. What the checks find is written under each picture. A refusal that names some shots sets those aside and draws the rest together again.
- **The cache command** trims all films' caches as one, oldest first, under the locks that making uses.

## What was checked

| Check                                              | Result                                                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| The whole suite, before the review                 | 579 quick tests and 130 rendered ones, exit code 0                                                                |
| The whole suite, after the fixes                   | 583 quick tests and 130 rendered ones, exit code 0. A first attempt timed out in one proof, as the computer slept |
| The finished production                            | All 794 files as they were                                                                                        |
| The film in production, in both looks              | Same plans and surveys. 9,464 values, no difference                                                               |
| Three of its final frames                          | 67.0, 66.9 and 66.8 dB, where 60 counts as the same                                                               |
| 5,002 generated things, nothing changed (proof 14) | 1.02 s and 1.00 s for the whole command, medians of 7. The mark is 2 s                                            |
| 5,002 things, one changed                          | 3 drawn: it, and the 2 made from it                                                                               |
| Listing every thing after an edit                  | 0.17 s for `wf resources` over 5,000 things, starting no renderer. The mark is 1 s                                |
| A film's gallery: 78 previews, empty render cache  | 492 s: 76 drawn, 2 refused                                                                                        |
| The same, nothing changed, 3 runs                  | 0.44 s each, 0 drawn                                                                                              |
| The page, at full size, in a browser               | All 76 pictures load from a local server; 9 loaded before scrolling. Light and dark both follow the computer      |
| `wf cache` on real caches                          | One film: 509 entries removed, 154 MB freed, in 0.59 s. Its stills untouched                                      |
| Planted mistakes, on a copy that passed untouched  | 32, all caught: 24 before the review, 7 for its fixes, and one against proof 14                                   |

## Looking at the pictures

The pictures show each thing as the look draws it. What the page says under them is true of the shots, and is the engine's checks speaking, not a fault of the gallery:

- **Most previews have their subject partly outside the safe area,** by 24 to 40%. The framing the film names was tuned for a thing on a table, not for a whole set or a globe.
- **A thing made to be cut open is 78% hidden while it is the subject,** by its own case.
- **One set has no whole,** so it is shown part by part. Its six views of the bench show it edge-on, as a thin line at the height of the camera, so a reader learns little about the bench from them. All twelve views have content: an earlier look, taken while pictures were still loading, suggested two were empty.
- **Two previews cannot be drawn:** a resource with its own control called `orbit`, which the stage's camera also has. That is a limit of the stage, not of the gallery, and it is listed below.
- **A thing's options differ too little to tell apart at this size** for some resources. Each picture opens at full size.

**Not judged:** motion and sound, which a gallery does not show; and pictures in a wide format, as every film here is tall. A test checks that the frames take the film's own shape.

## The proofs

| Status              | Proofs                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------- |
| **Passed**          | 1 to 12, 15 and 16. 14 now also times the gallery of 5,000 things                         |
| **Partly verified** | 13: restored from this Mac only (step 10). 14: the owner has not confirmed the objectives |
| **Blocked**         | Nothing now. Step 10 needs storage apart from this Mac                                    |
| **Failed**          | None                                                                                      |

## Planted mistakes

| Mistake                                                                  | Caught by                                  |
| ------------------------------------------------------------------------ | ------------------------------------------ |
| A preview's key leaves out what its resource is made of                  | The gallery test, and proof 14 at 5,000    |
| It leaves out the shot, the packages, the lockfile or the film's choices | The gallery test, one each                 |
| A file's old hash is trusted whatever the file now is                    | The gallery test                           |
| A preview that failed is never tried again                               | The gallery test                           |
| Pictures that nothing shows are kept                                     | The gallery test                           |
| A refusal that names one shot drops them all, or one by one              | The gallery test, both                     |
| Options that a dressing settles are shown again                          | The gallery test                           |
| Each part is shown, even where there is a whole                          | The gallery test                           |
| The command builds a layer of a kind it knows by name                    | The architecture test                      |
| A preview keeps the film's voice and reviews                             | The gallery test                           |
| Where the film starts a control is ignored, or keeps its name            | The gallery test, both                     |
| What the checks find is not carried to the page                          | The gallery test                           |
| Trimming drops the newest, or what is being made                         | The cache tests, both                      |
| A named film trims every film                                            | The cache command test                     |
| What can be made again is counted as kept                                | The cache command test                     |
| A size without its unit is taken as gigabytes                            | The cache command test                     |
| A profile's films are missed, or stills are trimmed                      | The cache command test, both               |
| Two galleries at once                                                    | The gallery test                           |
| A picture asked for and not given back keeps the old one                 | The gallery test                           |
| An entry trimmed while it is being listed                                | The cache test                             |
| `uses` left out of what a resource is made of                            | The architecture test, on the real library |
| Every picture cut to a tall frame                                        | The gallery test                           |
| An import that a resource does not name is let through                   | The architecture test's planted cases      |
| A profile's films missed inside a project with its name                  | The cache command test                     |

24 of these were planted before the review. Three of those had to be rewritten first, as their text matched nothing or changed nothing.

## What the fresh reviewer found

**One serious fault, and it is fixed.** A set drew its village with two other resources' Python, but did not say so, so an edit to either left its preview marked current. The engine cannot read a renderer's code, so:

- a resource now names what its code draws with, in a new optional field, `uses`, which its key covers
- the architecture test reads each resource's Python and refuses an import its definition does not name. It found exactly that set, which now names both. No picture changes, as no renderer reads the field
- a preview's key covers everything its resource reaches, once each, so two resources that use each other do not loop

**Also fixed, each with a test:**

- **Every thumbnail was cut to a tall frame,** whatever the film's format. Each now takes the film's own shape.
- **`wf cache --keep` could break a render that was listing its own entries,** if one was trimmed in between. A missing one is now passed over.
- **Two galleries of one film at once could remove each other's pictures.** One waits for the other now.
- **A picture asked for and not given back kept its old one,** and was counted as drawn. It is a failure now.
- **A profile's films were missed,** and counted as kept, where a project has the profile's name.
- **The new architecture rule** was missing from `docs/architecture.md`, and let a kind of layer named in double quotes or backticks through.
- **`docs/engine.md` said `wf cache` keeps only what was asked for.** It also keeps galleries and what commands work in, and says so now.

**Kept as written debt, in decision 016:** only one kind of layer can show things alone, and `layer=` picks one where two could; and a film that casts by meaning lends its previews no starting positions. **Stated, not built:** writing the page without drawing. The reviewer read "previews are optional" as asking for it. Decision 016 gives my reading: nothing needs a gallery.

## Speed

| What                                         | Before | Now                                    |
| -------------------------------------------- | ------ | -------------------------------------- |
| `wf gallery`, 5,002 things, nothing changed  |        | 1.02 s                                 |
| `wf gallery`, one film, nothing changed      |        | 0.44 s                                 |
| `wf gallery`, one film, after an engine edit |        | 133 s, with every frame already cached |
| `wf cache --keep`, 509 entries               |        | 0.59 s                                 |

The film's own frames, stills and finals are drawn as before.

## Health

| What             | Before step 8 | Now    |
| ---------------- | ------------- | ------ |
| Engine lines     | 8670          | 9513   |
| Extension lines  | 6016          | 6016   |
| Profile lines    | 2054          | 2054   |
| Contracts        | 27            | 27     |
| Code in one film | 0             | 0      |
| `npm run check`  | 15.0 s        | 15.0 s |

- **The engine grew by 843 lines:** the gallery is 527, the cache command 97, and the rest is the stage's `alone`, the studio's pictures, trimming across caches and the new field.
- **No extension or profile gained code.** One profile resource gained a line naming what it draws with.
- **Five extensions still have one user each,** the same five as before.

## Limits and debt

- **A resource whose own control is called as one of the stage's camera controls** cannot be the subject of a shot, as two controls would share one name. Two previews show it. The stage should give its camera controls their own names.
- **Gallery pictures are full size,** about 2.8 MB each: 215 MB for one film. `wf cache` lists them as kept and does not trim them.
- **Any engine edit draws every preview again,** as it is one of the packages a film is made with.
- **A new Blender alone is not noticed,** as no file in the repository changes.
- **`engine/cli/src/job-times.ts` names a verb** that the engine's own `wf bench --jobs` uses. It predates this step, and the new rule on kinds of layer does not cover verbs.

## Departures from the plan

- **`wf gallery <project>` rather than `wf gallery <owner>`.** A picture needs a look, a renderer and a compositor, and only a film chooses those. Owners narrow it.
- **The person names how things are shown** (`framing=` and `light=`), in the words of the kind of layer that shows them, because a gallery may not choose for a film.
- **The resource contract gained an optional field, `uses`.** Nothing that lacks it changes.
- **`LayerKind` gained an optional `alone`.** Nothing that lacks it changes.

## Tests removed or changed

- **None was removed, and no limit was loosened.**
- The architecture test gained two rules, each with planted cases: the engine knows no kind of layer by name, and a resource names what its code imports. One test of trimming expects the new answer, with what was left because it was in use.
- Proof 14 gained the gallery of 5,000 things.
