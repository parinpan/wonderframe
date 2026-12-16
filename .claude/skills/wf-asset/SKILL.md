---
name: wf-asset
description: Create or change a Wonderframe 3D asset (planet, object or character) with the Blender Python pipeline. Use when an episode needs a new GLB, or when an asset's geometry, nodes, clips or version change.
---

# Build an asset

> **Films** use `packages/film/blender/assets` and `kit/materials.py`, not GLBs. Search `npm run wf library -- <subject>` first, tag new work with `@resource`, and follow `wf-artdirect`. The GLB steps below are for real-time episodes.

**Output:** `packages/assets/library/<id>/` with `manifest.json` and `<id>.glb`, built by `packages/assets/blender/build_<id>.py`.

1. Write the manifest first: real dimensions with sources, node names, anchors, material slots, clips and exaggerations. `AssetManifestSchema` in `packages/core/src/asset.ts` defines it.
2. Write the build script using `packages/assets/blender/wonderframe.py`. `build_moon.py` shows measured data, `build_earth.py` shows vector outlines, `build_pip.py` shows a rig with clips. Read dimensions from the manifest; never repeat them.
3. Run `npm run wf assets <id>`. It builds, compares the GLB with the manifest and updates the typed registry.
4. Render the asset in a scene and look at it from more than one angle.

Conventions
- Blender is Z-up; the exporter converts. Planets: 0° longitude on +X, north on +Z in Blender. Characters face -Y in Blender.
- Materials are empty named slots. Looks live in `packages/style/src/materials.ts`; add new slots there.
- Node names use letters, digits and underscores, because Three.js strips dots.
- `fidelity: "measured"` is a promise. Record any departure in `exaggerations`.
- Put source data in `packages/assets/sources/` and its licence in the manifest. Confirm that a download is what it claims to be (size, format, a few known values) before using it.
- Versions: patch for fixes, minor for added nodes or clips, major when a name, scale or orientation changes.

**Done when** `wf assets` passes and a test covers anything that could be silently wrong, such as a mirrored map.
