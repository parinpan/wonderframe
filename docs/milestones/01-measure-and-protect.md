# Step 1: measure and protect

**Built:** a check for finished films, apart from the engine's own; a refusal to export in an experimental look; proof 1; most of proof 8; the `wf-develop` loop; objectives; a health line.

**Why apart:** a clean checkout holds 6 of the 794 protected files, so one check could not be both strict here and usable elsewhere. A machine that keeps the films says so in its own Git settings. There, a missing file fails every commit.

## Measured, on battery

| What                                         | Result                                       |
| -------------------------------------------- | -------------------------------------------- |
| Compile a film / survey it cold / warm       | 0.01 s / 3.9 s / 0.01 s                      |
| A whole `wf survey`, warm                    | 0.8 s                                        |
| Storyboard cold / warm                       | 11.9 s / 2.1 s                               |
| An open Blender: storyboard picture / lit    | 0.055 s / 0.2 to 0.6 s                       |
| The old engine's character scenes, final     | 7.3, 7.7 and 12.9 s a frame; 2.7 to 3.1 GB   |
| The same frames against the protected plates | 65.2 to 66.6 dB, where 60 counts as the same |

## Found

- **Fur lay differently in every process** in the test scene. Blender lists a UV sphere's faces in a new order each time. With points in a fixed order, frames match at 67 dB or better in any order, in two processes, and alone. Without the warm-up frame they fall to 28 dB.
- Two of the three finished scenes' _draft_ plates do not match their own final code (21 and 38 dB). They were drawn by earlier code. Restore tests must compare finals.
- `out/` still held a writable folder of finished films. It is read-only now.

## Status

| Proof | Status                                                                     |
| ----- | -------------------------------------------------------------------------- |
| 1     | passed. An engine that imports a look is caught                            |
| 8     | partly verified: Blender frames only. Finished frames wait for step 3      |
| 13    | partly verified: checksums, deletion and a shortened list. Restore: step 2 |

**Departures:** commits go to the branch `one-engine-core`. **Not verified:** speed on mains power. **Debt:** timings after an edit wait until projects are data and can be copied.
