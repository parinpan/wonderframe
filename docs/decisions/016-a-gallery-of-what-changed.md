# 16. A gallery of what changed, and a cache that can be trimmed

**Before:** nothing showed every resource a film may use, so the only way to see one was to put it in a shot. The cache could drop what was used longest ago (decision 006), but no command did.

**Now:** `wf gallery <project> framing=<name> light=<name>` draws every resource the film may use, alone and in its look, and writes one page whose pictures load as it is scrolled. Each preview has a key: a hash of the files of its resource and of everything that resource is made of, of every package the film is made with, of the lockfile and of the film's choices, and of the shot that shows it. Only previews whose key changed are drawn. `wf cache` says what each film keeps, and `wf cache --keep=20GB` drops what was used longest ago in all of them together.

## Why

- **By film, not by owner.** The plan said `wf gallery <owner>`. But a picture needs a look, a renderer and a compositor, and only a film chooses those. A gallery of a film shows exactly what it may use, drawn as it would be. Naming owners after the film narrows it.
- **The kind of layer shows the thing, not the engine.** The engine knows no kind of layer by name, so `LayerKind` gets an optional `alone`: the names it must be told, and the layer that shows one resource. The stage's is in `engine/standard`. Adding it breaks no kind that lacks it.
- **A thing starts as the film first shows it.** A control that nobody starts is an error, and a gallery may not choose for the film. Where the film itself starts a control, the preview starts it there. Where nothing does, the preview is not drawn, and the page says which control.
- **Keys are conservative.** Any change to a package's files, even a comment, draws every preview again, as the lock does for films. A gallery that showed an old picture as current would be worse than a slow one.
- **A resource says what its code draws with.** Its key covers what it dresses, contains and, new here, `uses`: others whose drawing code its own imports, without containing them. The renderer finds those imports by itself, but the engine cannot read a renderer's code. So the architecture test reads each resource's Python and refuses an import its `resource.json` does not name. It found one: a set that draws its village with two other resources' code. It now names them, which changes no picture.
- **Files are read only when they changed.** Each file's hash is kept with when it was written, which file it is and its size, and is used again while those three are the same. That is how a library of 5,000 things takes about a second when nothing changed.
- **Previews are drawn as storyboards are,** without refusing: what the checks find is written under each picture. A gallery is for looking.
- **Drawn together, then apart.** All changed previews go to one studio at once, which starts Blender once. A refusal names its shots, so those are set aside and the rest drawn together again. Only a refusal that names none makes each be tried alone.
- **Previews are optional** in that nothing needs them: no command reads the gallery, and a film is made without one. Writing the page without drawing was not built, as the page is for looking at pictures.
- **One run at a time** for each film and look, under a lock, as two would remove each other's pictures.
- **One trim across films.** Space is what runs out, and it is shared, so the oldest pictures go first wherever they are. Pictures someone asked for, such as stills and shots saved to open, are never trimmed. What another command is making is left alone, under the same locks that make it.

## Considered

- **Hashing only what each preview's drawing reads,** as the lock does by surveying. Precise, but it would start a renderer to find out that nothing changed.
- **A separate settings file for previews,** with framing and light per resource. More to keep, and a second place where a look is described.
- **The first position of each control** for a thing that nobody starts. That is a choice no one made, which the rules forbid.
- **Trimming by film, oldest film first.** One large old film would keep a recent small one from being trimmed fairly.

## Measured

| What                                                   | Result                              |
| ------------------------------------------------------ | ----------------------------------- |
| 5,002 things, nothing changed, whole command, median 7 | 1.02 s                              |
| 5,002 things, one thing changed                        | 3 drawn: it, and the 2 made from it |
| One film's 78 previews, empty render cache             | 492 s: 76 drawn, 2 refused          |
| The same after an engine edit, frames already cached   | 133 s: 76 drawn                     |
| The same again, nothing changed, 3 runs                | 0.44 s each, 0 drawn                |
| `wf resources`, which lists without reading every file | unchanged                           |

## Limits

- **A new Blender alone is not noticed**, as no file in the repository changes. Delete the gallery's folder to draw everything again.
- **A resource with no parts** cannot be pointed at, so the page lists it without a picture.
- **A preview that could not be drawn is tried again every time**, so the run after a failure is never free. The two refused here are refused before a renderer starts, so they cost little.
- **A resource whose own control has the name of one of the stage's camera controls** cannot be the subject, as two controls would have one name. This is the stage's limit, not the gallery's, and two previews of one film show it. It is listed as debt.
- **Pictures are kept at full size,** about 2.8 MB each, 215 MB for one film's 76. `wf cache` lists them as kept, and does not trim them.
- **One kind of layer shows things alone.** With two that could, the person must name one with `layer=`, and a resource only the other kind can draw is refused. Choosing a kind for each resource waits for a second kind.
- **A film that casts by meaning lends its previews nothing.** Where a set is chosen by what it fits, its controls begin nowhere, and a set with a control that must begin somewhere is not drawn.
- **Any edit to the engine draws every preview again,** as it is one of the packages a film is made with. With the frames already cached, that took 133 s for one film.

## Checked

`engine/cli/test/gallery.test.ts`, `engine/cli/test/cache-command.test.ts`, `engine/cache/test/render-cache.test.ts`, and proof 14 for the 5,000 things.
