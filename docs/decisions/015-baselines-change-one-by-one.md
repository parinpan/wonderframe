# 15. Baselines change one by one

**Before:** `wf bench --accept="why"` gave every shot it measured a new baseline, with that reason. Accepting one new shot also loosened the limits of the others, with a reason that was untrue of them, and said nothing about it.

**Now:** the reason goes only to the shots that were worse than their baseline, or had none. A shot that became clearly faster or lighter, beyond the same margins that make one worse (15% in time, 50% in memory), gets a tighter baseline that says so. Every other baseline stays as it was. The command prints the names of the baselines that changed.

## Why

- **A limit may only loosen when someone gives a reason for it.** Accepting one shot is not a reason for another.
- **Without tightening, limits could only loosen over time.** Tightening needs no reason: it makes nothing easier to pass.
- **Tightening only beyond the margins** keeps noise from setting a limit that the next ordinary run would fail.

## Considered

- **Naming the shots to accept,** as `--accept` with a list. More to type for the usual case, a new shot, and it still leaves faster shots where they were.
- **Tightening on every run of `wf bench`.** A measurement would change files without being asked. Here it changes them only when someone accepts.

## Checked

`engine/cli/test/studio.test.ts`: a new shot is accepted and an unchanged one keeps its reason and number; a shot that became faster gets a tighter baseline, and its old time then counts as worse.
