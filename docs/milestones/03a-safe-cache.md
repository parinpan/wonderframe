# Step 3a: one safe cache

**Built:** `engine/cache`, used by the Blender renderer and the compositor. `docs/decisions/006-one-safe-cache.md` has the reasons, the alternatives and the times. Contracts are unchanged.

**Tests:** proof 9 **passed**: an edit at seven moments, half of them followed by a kill; two commands at once; a full disk; and three ways of reading a file unseen. `engine/cache/test` does more of it faster, without Blender. Checking a final against its lock is **deferred** to step 6, when locks exist.

**The fresh reviewer broke it in three ways,** and named seven smaller faults. All ten are fixed, and the faults in code have tests. Six mistakes they planted had passed my tests; all six are now caught.

**Speed:** no job is slower. Frames match the ones from before at 66.8 dB or better, where 60 is needed.

**Not verified:** network drives, Linux, Windows, loss of power. **Debt:** nothing trims the cache until `wf cache` (step 8). An ended test run may leave a work folder for a day.

**Departures:** SQLite's lock replaces the planned process number and signs of life, and locks live on the computer instead of in the cache. Copies are ordinary ones on macOS, because Node cannot make instant ones there.
