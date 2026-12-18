# What removing the first engine deleted, and what stayed

Removed on 18 December 2026, after three conditions held:

- a copy of the archive on independent storage, the network share `192.168.178.32:/wonderframe`, passed every checksum, also after the share was mounted again so that nothing was read from memory
- a full restore from that copy worked offline, with the repository and the local archive unreadable: all 794 protected files matched, the first engine's 41 tests passed, a still of each film was identical to one made the same day, and a Blender frame was 66.6 dB from its plate
- the owner agreed to this list

## Stayed, at the same paths

Every one of the 794 protected files, and what says what they are:

| What                                                   | Where                                 |
| ------------------------------------------------------ | ------------------------------------- |
| Both films, a draft of the proof                       | `out/moon-same-side/`                 |
| Style frames and the first voice take                  | `out/style-frames/`, `out/take-1/`    |
| 775 rendered plates, about 1 GB, still kept out of Git | `plates/`                             |
| The narration and its timing                           | `narration/`, `narration.json`        |
| The list of protected files, and its checksum          | `references.sha256`, `protected.json` |
| The record, and how each film was declared             | `project.json`, `record/`             |
| The facts, the creative direction, the notes           | `facts.json`, `docs/`, `CLAUDE.md`    |
| The setting that keeps Biome out of this folder. It was on the list, and kept: without it `npm run format` rewrote two of the files above | `biome.json` |

## Deleted from this folder

| What                                                                             | Files                                                                                         | Size   | Where a copy is                                                                                                            |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- |
| `toolkit/`, the first engine                                                     | 84 in Git                                                                                     | 49 MB  | Git history, and the archive's source from the tag `moon-references`                                                       |
| Its source maps and coastlines                                                   | 7 of those 84                                                                                 | 51 MB  | 4 are in the `solar-system` pack, identical. 3 were for the earlier Three.js models and are only in the archive, identical |
| Its compiled Python                                                              | 26, ignored by Git                                                                            | small  | Made again by Python                                                                                                       |
| Its derived Earth map                                                            | 1, ignored by Git                                                                             | 199 MB | The archive's derived maps, identical                                                                                      |
| `studio/`, its Remotion Studio                                                   | 2 in Git, and its own installed packages                                                      | 740 MB | Git history and the archive                                                                                                |
| Its own installed packages                                                       | `node_modules/`, ignored by Git                                                               | 792 MB | The archive's installed packages                                                                                           |
| `episode.ts`, `proof.ts`, `index.ts`                                             | 3                                                                                             | 7 KB   | Git, and as JSON in `record/`                                                                                              |
| `package.json`, `tsconfig.json`, `remotion.config.ts`, `ruff.toml` | 4                                                                                             | 2 KB   | Git                                                                                                                        |
| `test/`, the old engine's tests                                                  | 7: 6 of the old engine, and the test that compares `record/` with `episode.ts` and `proof.ts` | 32 KB  | Git                                                                                                                        |
| `.ruff_cache/`                                                                   | ignored by Git                                                                                | small  | Nothing needed                                                                                                             |

In all, 100 files in Git and about 1.8 GB on disk.

## Changed in this folder

- **`CLAUDE.md`** names `npm run wf verify moon-same-side` instead of its own script, and no longer mentions `toolkit/` or the Studio. **`.gitignore`** keeps `plates/` out of Git, and dropped the lines for `toolkit/`.

## Changed outside this folder

- **npm packages that only it used:** `three`, `@react-three/fiber`, `@gltf-transform/core`, `@remotion/three` and `@types/three`, about 32 MB, left `package-lock.json` and `node_modules`, with 17 others that only they used. Nothing was downloaded.
- **`test/architecture.test.ts`:** the named exemption for the old engine was deleted. One rule used a copy of its code as the mistake to plant, and now uses an invented one.
- **Shared documents** that mention the first engine still being here were brought up to date, without naming it.

## After it

The JSON in `record/` is now the only copy of how the films were declared, apart from the archive and Git history. The test that compared it with `episode.ts` and `proof.ts` went with them, and the record's checksums guard it instead.
