# Step 3d: movements plug in

**Built:** verbs, phrases and curves are listed by whoever owns them: the engine, a pack, a profile or one film. `docs/decisions/009-registered-movements.md` has the reasons and the alternatives.

| Check                                                         | Result                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| The film in production, two looks, before and after           | Same plans and surveys. 9,464 values, no difference           |
| Three final frames, before and after                          | 67.0, 66.9 and 66.9 dB                                        |
| The two hardest performances we have, as verbs                | Every joint on every frame within 0.0000000006°               |
| Proof 4: a foreign phrase, verb, curve and camera moves       | **partly verified**: in Blender. In a second renderer: step 4 |
| The engine's noise beside Blender's, 20,000 frames, 4 periods | Strength 0.45 to 0.47 against 0.45 to 0.61; speed within 5%   |

I looked at frames of proof 4: the camera circles the ball, steps a quarter of the picture aside, and keeps its subject.

**Speed:** every shot is now worked out twice, and a 540-frame film still compiles in 1 ms. `wf check` takes 0.77 s.

**Health:** the engine grew by 1,005 lines over 3c and 3d together, for the loaders, the score and the standard movements. The two parts share one row in `docs/health.md`, as they share a commit.

**Changed on the way:** controls say how they `mix`. Five verbs and three curves left the core, and their tests went with them to `engine/standard`. No test was removed.

**Limits**

- A verb that follows something is told where its own puppet stands. A film will say that once it can place its cast, in step 4.
- What is followed may not follow something itself.
- The trial performances are in the profile's tests, not in its library. Moving them in is part of the asset migration, which waits for your go-ahead.

**The fresh reviewer said it was not ready.** 11 of the 14 mistakes they planted survived. Seven findings, all fixed, each with a test:

- **Ordinary phrases failed at some times,** such as at the start of a shot, or when two lengths rounded differently. A phrase is now counted in whole frames from one point.
- **A curve that never arrives was accepted,** and so was one with no value on the camera. Both are refused.
- **A follower that divides by a distance could never compile,** because the first pass knows no distances. That pass no longer judges it.
- **A verb that carries something from one shot to the next went unnoticed.** The second pass now loads every verb anew and starts from the last shot.
- **A film could list another film's code.** A file must now be the owner's own.
- A verb that fails, waits, writes late or splits a frame is named. A misspelled field is never ignored.
- The scan for clocks and dice missed some spellings, and skipped a verb that shared a curve's name.

They also pointed out that the core still named one curve. It now names none: a camera control has no usual speed, so an action must say how long it takes.

**Departures:** none.
