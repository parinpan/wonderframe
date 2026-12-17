# Step 3b: the engine computes every value

**Built:** motion, camera timing, caption phrases and label boxes are plain data in the plan. Blender, Remotion and skins play them. `docs/decisions/007-the-engine-computes.md` has the reasons.

| Check                                            | Result                                       |
| ------------------------------------------------ | -------------------------------------------- |
| A real film's values, two looks, old against new | 11,588 compared, no difference               |
| The reviewer's own comparison, six frame rates   | 260,000 compared, none over 0.00000000000004 |
| Three final frames, old against new              | 67.0, 66.9 and 66.8 dB                       |
| Mistakes planted in the new code                 | 12 of 12 caught. Before the review: 0        |

**The fresh reviewer found no wrong value,** but showed that only a private script protected them. A table of old values is now a test. They also found that the rule against thinking while drawing could be dodged in four ways; it now reads every renderer, compositor and profile.

**Contract changes:** a plan has `controls`, `firstKey`, `elapsed` and `progress` in place of `drivers`. A compositor receives `labels` in place of surveys, and a skin receives finished captions and labels. Every user moved in the same commit.

**Cost:** a plan compiles in 0.7 ms and weighs 35 KB, up from 20. With 300 controls for 10 minutes it would weigh 12 MB. Whether the compositor copes with that is **unverified**.

**Still fixed in the engine:** the three curves, and `settle` for every camera move. Part 3d opens them.

**Departures:** none.
