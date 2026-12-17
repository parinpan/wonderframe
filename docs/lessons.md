# Lessons

Each mistake, and what now catches it.

| What went wrong | What catches it |
|---|---|
| One edit to any Python file made every plate stale and deleted finished ones | Per-shot cache keys; `cache-key.test.ts`. Renders never delete plates |
| A resumed render would have changed Pip's fur | `finish.warm_up`. No automatic test yet: it needs a furry asset in the new library (stage 3) |
| A label was placed over the thing it explained | `label-covers` and reserved label room; `production.test.ts` |
| A subject stayed the subject after it was hidden | `subject-hidden` |
| The hidden-share estimate was badly low | `wf survey --calibrate`, run by hand |
| Two surveys shared one temporary file | File names include the shot |
| Metal went black when its light stopped reflecting | Nothing automatic. Look at a full-size still: metal needs something to reflect |
| The wrong and right keys looked like one key | Nothing automatic. The muted test: show a fresh reviewer frames without words |
| Timings included one-off setup | `measure.py` discards the first frame after each settings change |
| Renders took 25 times longer with the laptop lid closed | Nothing automatic. Use `caffeinate -i`, keep the lid open and plug in |
