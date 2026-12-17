# 8. A project is JSON, and names its choices

**Before:** a project was an npm package. `project.ts` imported every choice as an object, and shots were written with TypeScript helpers whose types were generated from the assets. A wrong name failed to compile.

**Now:** `project.json` names its choices and `production.json` holds its shots. A film is no longer a package and has no code, except in its own models.

- **Why:** every film changed one shared lockfile and needed an install. With hundreds of films, each would have touched the others.
- **A name is a folder,** so nothing is registered or scanned. `"renderer": "blender"` is `extensions/renderer-blender`. An unknown name is refused, with a list of those that exist.
- **How a voice should sound belongs to the profile,** beside the other looks. A film now only says which narrator speaks. No profile has chosen a voice yet, so `wf check` refuses a film that names a narrator until one does.

This reverses the part of decision 5 that avoided names.

## What was lost, and what replaces it

A wrong name is no longer underlined by the type checker. `wf check` finds it instead, with names, timing, the film's reviews and everything already measured. It renders and measures nothing, and only asks Blender for its version. It took 0.8 s, where 1 s is the objective. It also writes a schema with the names that exist in that film, so an editor completes and underlines them. It offers every name in the film, not only those of the shot being written; `wf check` is exact.

A film also has one folder of assets, where it could once list several packs. Shared ones come back in step 4.

## Considered

- **YAML.** It allows comments, but needs a new dependency, and words are JSON already. A `note` does the job.
- **Keeping TypeScript as an option.** Two ways to write a film would have to mean the same for ever.

## Proof

The film in production compiles to exactly the same plan and survey as before, in two looks. Proof 7 opens two invented films in turn, at once and alone, and gets the same settings, plans and keys each time. A part that remembers the last film is caught, whether it keeps it in memory, in the environment or in a file.
