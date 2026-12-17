# 13. What it took to move a whole world in

**Before:** a puppet, five sets, two planets and a machine lived inside one finished film, with an engine of their own.

**Now:** they are resources, recipes and movements that any film can use. Three scenes made with them are drawn by the shared renderer. `docs/milestones/05-the-first-world.md` has the results.

The contracts grew by what these scenes needed, described without naming them:

- **A control can say where it rests** (`rest`): the position that changes nothing. A film that does not mention it begins there, so nobody states 26 joints of a puppet. Several movements may share a control, so breathing, following and surprise can all move one head.
- **A set or a thing can light the scene** (`lamps`), and a light in a look can have controls. Moonlight can then rise on a word.
- **A part can say what it gives to the surface that covers it** (`gives`), such as height or how deep the water is. The look decides what to paint with it.
- **A movement can ask where something is, as seen by somebody else** (`seenFrom`). A puppet turns its head by where a thing is for it, wherever both stand. What is followed may not ride on something that follows, because it was measured before that moved. A kind of layer says who carries whom (`under`).
- **An assembled resource hands options on** to what it contains.
- **A profile may keep films of its own,** in `profiles/<profile>/films/`, to show and measure what it has. They are ordinary films. Putting them among the projects would have made a look's test card look like a production.

## Considered

- **Verbs for the planets and the machine in their own pack.** They only ever turn and slow down, which any wheel does. So `spin` is in the pack for staging, with the camera's `arc`.
- **A cache for maps that are worked out, as the plan said.** Not built. The largest takes 2 seconds, and checking a 190 MB source file so that the cache could be trusted takes 1.5.
- **Keeping the maps inside Blender's scene.** It costs memory, and only a scene that is saved needs them. They are packed then.
- **Blender's own noise for idle movement.** Nothing outside Blender could repeat it, so the engine has `wander`, and what looks natural was judged again.
- **A dressed copy of every thing in the pack.** One of the globes needs no dress but a surface, so films use the pack's own.

## How a copy was judged

Two pictures of one scene drawn by the original differ by 38 to 41 dB when only the pattern of its sampling noise changes. Each copy is closer than that to its original, at 48 to 60 dB, under the same camera, light and pose. Movement was compared first, as numbers: every joint on every frame is within 0.00001 degrees.

## Limits

- The scenes are near copies and not exact ones. What is left is noise, mostly in fur.
- Fur can be drawn by one renderer only. The shared `model` form cannot say it.
