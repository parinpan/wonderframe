# 12. A resource has one definition, one owner and any number of forms

**Before:** an asset was a Python file in one film. What it offered was found by starting Blender. Another film could copy it, another renderer could not read it, and a profile held a look and nothing else.

**Now:** a resource is a folder, `resources/<name>/`, in whatever owns it: a film, a profile or a pack. `resource.json` says what it means, its parts, controls, options and surfaces, and where its **forms** are. Its name is `<owner>/<name>`.

- **Who owns it is decided by who could use it,** not by where it was first made. This replaces the rule that something moves up only when a second film needs it. The owner of Wonderframe decided this.
- **Three ways to combine things, kept apart.** _Dressed_ (`from`): a look's version of a pack's resource. _Assembled_ (`contains`): built from others, as deep as needed. _Attached_ (`on`): in one shot, standing on a mark of another.
- **The definition is a promise.** A renderer compares it with what it built, and stops at any difference.
- **A name may mean something** that each look answers in its own way, such as `staging/tabletop`. A claim is built and measured, never believed.
- **Two forms.** `blender` is code, and can do anything. `model` is a glTF file without code that any 3D renderer can read.
- **A look is data.** A shot's key holds only the surfaces, lights and recipes that it uses, so a new colour redraws nothing that does not have it.
- **A default needs a reason and an approval.** Without the second, drafts say so and a final refuses.
- **Numbers have three kinds.** Technical ones are right or wrong. Tuning trades cost against quality. Both stay in the renderer, in `values.py`, and no other file there may hold one. A creative number is one a viewer could call a choice. It belongs to the film, the look or the resource, so the soft edge behind captions moved to the looks, and the bevel of an edge to whoever shapes it.

## Considered

- **A folder per film, and copying.** Simple, and every correction would be made again in every film.
- **A shared library of finished assets.** It would have a look, and then every film has that look.
- **OpenUSD as the format.** Its ideas are used here: composition apart from hierarchy, and materials asked for by purpose. The format itself would add a large library, and neither Blender's importer nor a flat renderer needs it.
- **Inheritance between resources of any depth.** No resource needs two levels. Allowing it later breaks nothing.
- **Everything as glTF.** Fur, wear and controls that depend on each other would be lost.
- **Converting the assets that exist** to the shared form. They would lose what makes them good, for a renderer that nobody has chosen.

## Proof

Proof 3 draws one film in two renderers that share no code. Proofs 2, 10, 12 and 15 remove packages, change one thing, change a shared default, and let two films share a world. Proof 6 loads two looks at once. `docs/milestones/04-open-assets.md` has the results.

## Limits

- A renderer draws surfaces its own way, once for each look. Only shape, meaning and movement are shared.
- `whole` of something assembled does not include what it contains.
- The flat renderer exists to prove the contract. It is not for films.
