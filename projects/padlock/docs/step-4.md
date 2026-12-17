# This film after step 4 of the engine's work

Nothing in the picture changed: the same plans, and the same 4,874 values in Night Workshop and 4,590 in Plain. Final frames 82, 236 and 444 match the old ones at 67.0, 66.9 and 66.8 dB, where 60 counts as the same.

## Seconds a frame, and gigabytes

First measured on battery, and now plugged in, so a small difference means nothing.

| Shot      | Draft, first | Draft, now | Final, first | Final, now | Memory of a final, first | Now  |
| --------- | ------------ | ---------- | ------------ | ---------- | ------------------------ | ---- |
| inside    | 0.528        | 0.535      | 6.404        | 6.408      | 2.26                     | 2.29 |
| wrong-key | 0.444        | 0.437      | 6.588        | 6.341      | 1.90                     | 2.04 |
| right-key | 0.593        | 0.587      | 7.260        | 6.937      | 1.67                     | 2.30 |

Memory changes from run to run, between 1.4 and 2.3 GB. 300 frames without stopping were no slower at the end, and memory stayed level after frame 50.

## For the owner to look at

The lock is shared now, in `pack-mechanisms`, and still holds numbers that were chosen for this film:

- how large it is and how high it stands (`SCALE`, `STANDS_AT`)
- where the key waits (`waiting: 0.12`)
- how far the barrel moves when it is blocked (`blocked: 0.075`), more than a real one would, so that it shows

They stay until another film wants something else, or you say whose they are.
