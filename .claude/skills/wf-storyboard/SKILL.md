---
name: wf-storyboard
description: Plan a Wonderframe episode's scenes by choosing templates, props, cues and pacing as typed data. Use after the script is drafted, or when scenes need reordering or re-timing.
---

# Storyboard as data

> **Films:** sketch every shot first, name each one's physical metaphor, camera and transition, and rank the shots by importance. Then make style frames with `wf-artdirect`. The steps below are for real-time episodes.

**Input:** script and facts. **Output:** `episodes/<id>/episode.ts`, rendered as stills.

1. Read `packages/stage/src/templates/props.ts` for the available templates and `packages/assets/src/registry.generated.ts` for assets. Reuse before you build.
2. For each scene, name the one thing the viewer should notice. If two things move, only one should matter.
3. Write scenes with `defineEpisode()`. Copy `episodes/moon-same-side/` for a new episode, including its `package.json` and `index.ts`, then register it in `studio/src/root.tsx`.
4. Pacing: `leadInSeconds` and `tailSeconds` are guaranteed silence; spare time is shared by `holdWeight`. Use `opening: 'cut'` when shots continue each other and `'fade'` when they do not.
5. Fill in `note` wherever size, distance, speed or anything else is not literal.
6. Run `npm run wf stills <id>` and look at every image.

If no template fits, use wf-animate to add one. If an object is missing, use wf-asset.

**Done when** the stills tell the story with the captions covered up.
