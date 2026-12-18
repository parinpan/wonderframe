# Performance

Absolute objectives, so that slow drift cannot pass. They are for an M4 Pro with 24 GB, plugged in. **The owner has not confirmed them yet.** Until then a miss is reported. Afterwards it fails the checks. It is never met by lowering quality.

|                | Objective                                                                             |
| -------------- | ------------------------------------------------------------------------------------- |
| Responsiveness | `wf check` after an edit: 1 s                                                         |
|                | A preview opens, and the first picture of a changed shot appears: 10 s                |
|                | An edit to words, sound or captions shows in 2 s                                      |
|                | A draft of one changed 10-second shot: 3 min                                          |
| Throughput     | A 90-second final in 8 h, so 10 s a frame with everything else included               |
|                | Starting, building scenes and putting the film together: at most 5% of a final        |
| Memory         | Peak 8 GB, and no growth beyond 10% from frame 50 to frame 300                        |
| Cache          | Wrong reuse: 0. Redraws when no declared file or compiled value changed: 0            |
| Scale          | From 10 to 5,000 assets and 1 to 1,000 films, one film's commands slow by at most 10% |
|                | Checking time grows no faster than the number of shots                                |

The 1 s and 10 s limits are the [usual ones](https://www.nngroup.com/articles/website-response-times/) for keeping a train of thought, and attention.

## How each kind of film is measured

Cold (empty cache), warm (nothing changed), after an edit (a word, a control, a colour, an asset), seconds a frame, peak memory and its growth, and response. `npx vitest run --config vitest.full.config.ts 14-budgets --reporter=default` lists every objective with its value. `wf bench <project>` times frames and keeps the results with the film; `--accept="why"` gives a new baseline to the shots that were worse or new, tightens those that became clearly faster, and names each it changed (decision 015); `--long=300` draws without stopping, and `--jobs` times whole commands. Results from different machines, or on battery and plugged in, are not comparable.

## Scale

Measured by proof 14 on a library that it makes: 5,000 things in 50 packs, 300 profiles and 1,000 films, against 10 things, one profile and one film. On battery, medians of seven, in turn.

| Command on the same film                         | Small to large | In the large library |
| ------------------------------------------------ | -------------- | -------------------- |
| `wf check`, whole command, for a film of 3 shots | 1.00 times     | 0.59 s               |
| `wf resources`, whole command                    | 1.02 times     | 0.17 s               |
| `wf check` on a film of 100 shots, in the small  |                | 0.75 s               |
| `wf gallery` of all 5,002 things, none changed   |                | 1.02 s               |

Each of 100 shots costs 0.87 times what each of 10 does. A film is only ever looked up by name, so nothing lists the library, except `wf gallery`, which is asked to.

The gallery reads every resource and the size and age of every file it is made from, and hashes only files that changed. One changed thing draws only its own previews and those of what is made from it (proof 14).

## A film's gallery, and trimming

Measured on one film of the real library, plugged in.

| What                                                       | Seconds |
| ---------------------------------------------------------- | ------- |
| 78 previews, empty render cache                            | 492     |
| The same, after an engine edit, every frame already cached | 133     |
| Nothing changed, three runs                                | 0.44    |
| `wf cache --keep=0GB` of that film: 509 entries, 154 MB    | 0.59    |

Drawing every preview again after an engine edit is the price of keys that never call an old picture new. Each picture is kept at full size, about 2.8 MB.

## The preview

Measured on a film of three shots, plugged in and charging, from saving a file to the window being told. The window looks for news four times a second.

| After                                           | Seconds |
| ----------------------------------------------- | ------- |
| Opened with nothing drawn: the page answers     | 2.3     |
| Opened with nothing drawn: the first 3D picture | 4.5     |
| A word changed                                  | 0.8     |
| A mistake in a file                             | 0.1     |
| A longer line: the first new 3D picture         | 3.8     |

## An open Blender could be interactive

Measured on one real scene at half size, on battery, with Blender kept open:

| Picture               | Seconds      |
| --------------------- | ------------ |
| Storyboard            | 0.055        |
| Lit, one sample       | 0.20 to 0.33 |
| Draft quality         | 0.42 to 0.59 |
| Setting every control | 0.0005       |

Today each command starts a new Blender, which costs about 1 s to build the scene and 1 s to warm up. A session that stays open is the way to dragging a control and seeing it move. It is not built, and needs no change to how scenes are described.
