# 9. Movements plug in

**Before:** five verbs were a list in the core, and three curves another. One film's odd movement meant changing the engine.

**Now:** a verb is a function that writes to a score, a phrase is data made of other actions, and a curve says how far a movement has got. A package lists its own under `wonderframe` in its `package.json`, and a film under `adds` in its `project.json`. Others use them as `owner/name`. The engine's own are in `engine/standard` and come in by the same door. The core may not name them.

- **Reading the lists runs no code.** Only what a film uses is loaded.
- **A verb sees** its beat, every other word in the shot, the profile's pacing and where things are. It cannot reach a renderer, a file or a clock.
- **Several may write to one control.** Its contract says whether it is `exclusive`, or lets layers `add` or `multiply`. The camera has six such controls around whatever view it has: `turn`, `rise`, `distance`, `across`, `up` and `lens`.
- **Background movement** is worked out when the shot's length is known. It neither lengthens the shot nor counts as something happening.
- **Following:** only the renderer knows where a part is, so it measures first and the shot is compiled again. What is followed may not itself follow, because it was measured standing still.
- **A phrase states no number of its own.** That would be one film's timing passed on to all.

## How a wrong movement is caught

Every shot is worked out twice, the second time from its last frame to its first. A verb that counts, remembers or rolls dice comes out differently and is named. A 540-frame film still compiles in 1 ms. A second test reads the source for clocks, files and the network. Both find mistakes, not malice: an extension is code you chose to install.

## Considered

- **Formulas in the data,** such as `"sin(frame / 10)"`. A language of our own would grow for ever. TypeScript is one already.
- **Letting the renderer move things,** as Blender's drivers can. A second renderer would have to copy the first, and a lock could not see a change.
- **Compiling until following settles.** Chains and loops need it, and no film does.

## Proof

Two of the hardest performances we have, from a film made with an older engine, were written as verbs. Every joint on every frame matches within 0.000000001°. They wait for two words, layer up to four movements on one joint, and follow a moving thing with two different delays. Proof 4 adds a phrase, a verb, a curve and camera moves from a pack that exists only in the test, and checks them in Blender.
