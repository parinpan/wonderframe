---
name: wf-animate
description: Add or change Wonderframe motion, including scene templates, camera moves, character performance and overlays. Use when a scene needs movement or a layout that no existing template provides.
---

# Animate

> **Films** are animated in Blender: use `wf-film`. The steps below are for real-time episodes drawn by React Three Fiber.

Read the official `remotion-markup` skill, especially `3d.md`, for Remotion rules. This skill covers only the house rules.

1. Prefer, in order: new props on an existing scene, a new clip in a character's build script, a new component, a new template.
2. A template is a component in `packages/stage/src/templates/`. Add its props to `props.ts`, its cues to `templateCues` in `episode.ts`, and its case to `SceneTemplate` in `episode-video.tsx`. The compiler points out anything you miss.
3. Put maths in `packages/stage/src/choreography/` as plain objects with tests. Templates only arrange.

Rules
- Everything is a function of `frame`. No `useFrame`, clocks, `Math.random` or CSS transitions. Use Remotion's `random(seed)`.
- Move with `ease()` and the curves in `@wonderframe/style`. Colours, type sizes, lenses and lights come from there too.
- Move the camera with `Shot.towards()`, and place labels with `Shot.project()`.
- Brass means "look here". Use it for one thing at a time.
- Do not cast shadows between bodies whose distance is shortened: it shows eclipses that never happen.
- Physical motion needs a test that proves it, as in `packages/stage/test/choreography.test.ts`.

**Done when** tests pass and you have looked at the motion in sequence, not only at single stills.
