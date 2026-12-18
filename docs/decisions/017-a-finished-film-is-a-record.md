# 17. A finished film is a record, not a set of choices

**Before:** a finished project was known only by the list of files that may never change. What it was, which engine made it and where its films were declared lived in its code and its notes. Once that engine is removed, the code goes with it, and nothing a command can read would say what the films were.

**Now:** its `project.json` is a record, with `"status": "finished"`:

- what it is called, and the names that belong only to it, which shared code may not use
- which engine made it: a description, the Git tag that holds that engine, and where its archive is
- each film: its title, its delivered file, which must be among the protected ones, and a file in the project that declares it
- other files worth reading, by what they are
- the checksum of every file it declares or keeps

How each film was declared is saved as JSON beside it, **exactly as the old code exported it**, which a test of the project showed until that code was removed. The record's checksums guard it now. `wf explain` reads the record, `wf verify` checks it with every protected file, and every other command refuses.

## Considered

- **Staging the old films in the new engine.** It would describe pictures that were never drawn. Their pictures are the plates and films that are protected, and the record points to them.
- **Making the record fit `ProjectSchema`.** Every choice would be an empty value or a lie, and `wf check` would try to compile it. A separate schema says only what is true of a finished film, and nothing can draw from it.
- **Deciding that a project is finished by its record.** The list of protected files already decides it, and is guarded by its own checksum. The record must agree with it, so a film cannot be called finished without files that are protected, or protected without a record.
- **Adding the record to the protected list.** That list may never be edited, by the owner's rule. So the record carries the checksums of the files it points to, as `protected.json` carries the checksum of the list. The architecture test checks them, and that each film is protected, without the films, so a checkout that has none still notices.

## Proof

- `engine/cli/test/finished-project.test.ts`: an invented finished film. `wf explain` prints its record. Every other command listed by `wf` refuses it. `wf verify` fails when the record is gone, names another project, names a film file that is not protected, or names a declaration or kept file that is missing, outside the project, changed or without a checksum, has a checksum that nothing points to, and when it is a set of choices instead.
- `test/architecture.test.ts`: every finished project's record is readable and true, checked without its protected files, so on any checkout.
- The project's own test showed that its saved JSON equals what its old code exported, until that code was removed with it.

## Limits

- `project.json` itself is guarded by Git alone. Whoever edits a file it points to can edit its checksum too, as with `protected.json`, and Git shows both.
- The old engine has been removed, so nothing can export the declarations again. Apart from the archive and Git history, the JSON is the only copy, as the plates are, and the record's checksums guard it.
