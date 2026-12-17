# 10. A shot is words, time and layers

**Before:** every shot was one 3D scene. Its set, cast and camera were fields of the shot, a title card needed an empty set, and everything a viewer saw had to be a folder of numbered pictures.

**Now:** a shot has any number of layers, from back to front. None at all is a title card. Every layer has an area, an opacity that any movement can write, and perhaps a mask. What else it says depends on its **kind**.

- **A kind of layer is registered,** as movements are. It says what data it takes, offers parts and controls to beats, and ends as a **source**, or as a plan that a renderer turns into one.
- **A source** names a player, its files if it has any, and plain data. `frames` and `still` come with a compositor. Any other player comes with the kind that needs it, so neither the engine nor a compositor has a list of media.
- **Two kinds ship,** in `engine/standard`: `stage`, which is the old 3D scene, and `picture`, which is one drawing or photo. Neither has a privilege. The core may not name them.
- **A film may use several renderers, or none.** Each layer goes to one that draws its kind. Where two could, the film says which. `wf check` names every mismatch before anything is drawn.
- **Each layer is cached alone.**

## What the viewer can still see

The checks used to look inside one scene. Now a subject counts as visible by its own layer's opacity and mask, less what the layers above cover.

- A layer above counts as solid wherever it lies, unless its kind knows better. A see-through one must be allowed, with a reason.
- Nothing here looks at pictures. A subject seen through a picture used as a mask is therefore always reported, so that a person looks.

## Considered

- **A list of media in the engine,** such as image, video and chart. Every new one would change the engine and every compositor.
- **Files for everything.** A still would be copied once for every frame, and a chart would be rendered twice.
- **Effects and blend modes on every layer.** No film needs one. A field can be added later without changing a kind.
- **Nested layers.** An area covers insets and side-by-side views. Nesting would give every check a second way to be wrong.

## Limits

- A stage fills its area. It cannot be see-through in places, because glow and colour grading at soft edges need checks of their own.
- Only a stage and the film's own pictures can be measured. A foreign kind says where its parts are, or cannot be followed.

## Proof

Proof 5 draws a bar that nobody here has heard of, live and without files, see-through and cut to an ellipse, over a 3D scene. The colour in the middle is the average of both, and the picture around it has not changed. Proof 11 makes a film of words and one drawing from JSON alone.
