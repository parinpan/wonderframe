# 7. The engine computes every value

**Before:** easing lived in Blender's Python, and the skin worked out caption phrases and label positions while it drew. A second renderer would have had to copy the first, and an engine edit could have changed a film without anything noticing.

**Now:** the plan holds plain values. For every frame: each control, how far each camera move and glance has got, and how much of the shot has passed. For each shot: caption phrases with the moment each word is said, the area they go in, each label's box, and where the thing it names is. Film pipelines do the same when they [bake animation into samples](https://openusd.org/dev/user_guides/time_and_animated_values.html).

- **Where a camera must stand stays with the renderer.** Only it knows the shapes.
- **Where a caption breaks into lines stays with the browser.** Only it knows the font.
- **How words look, enter and leave stays with the skin,** including whether a phrase shows its last comma. That is the profile's to choose.
- **Drawing code may call almost nothing in the engine:** one helper that names a frame's file, and two that check data a renderer hands over. `test/architecture.test.ts` reads every renderer, compositor and profile, and refuses anything else. It cannot see timing invented in a renderer's own Python; comparing pictures does.

## Considered

- **Sending curves by name,** as before. Smaller, but every renderer must then implement every curve in the same way, and a curve added by a film or a profile would need a change in each.
- **Rounding the values** to shorten the plan. A plan is tens of kilobytes, so there is nothing to gain.

## Still fixed, until verbs and curves can be registered

Every camera move and glance uses `settle`, and the three curves have numbers of their own. They were constants in the Blender extension before. Now they are the engine's, which no film or profile can change yet.

One behaviour changed. A control told to move to where it already stands no longer counts as bending the facts.

## Proof

11,588 values of a real film, in two looks, against what Blender's Python and the skin computed before: no difference at all. 558 more points on the three curves: at most 0.0000000000000001. Planting an error of one part in a trillion was noticed. A reviewer compared another 260,000, at six frame rates, and found none further apart than 0.00000000000004. A small table of the old values is kept in `engine/core/test/values.test.ts`, and twelve mistakes planted in this code were all caught.
