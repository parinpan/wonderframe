# Where each old piece went

The first film kept a library of 35 pieces. This says who owns each part of them now, and why. The originals are untouched, in the archive and Git history. "Pack" means `solar-system`, unless another is named. On 18 December 2026 the owner confirmed that the measured globes and the orrery's machinery belong in that pack, apart from this world, which dresses them.

## Things, and what they are made of

| Old piece       | Measured data                           | Shape and mechanism                                  | What it does                                            | How it looks                                                    | Where, when, how fast                                                          |
| --------------- | --------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Pip             | None                                    | Profile: `pip`, with its skeleton and 26 controls    | Profile: `alive`, `watch`, `notice`, `delight`, `blink` | Profile: 16 surfaces called `pip-…`                             | Film                                                                           |
| Earth           | Pack: coasts, ice, hand-placed drylands | Pack: `earth`, with its cloud and air as parts of it | None                                                    | Profile: `earth` dresses it in enamel and felt                  | Film                                                                           |
| Moon            | Pack: height and brightness maps        | Pack: `moon`                                         | None                                                    | Profile: the surface `regolith`                                 | Film                                                                           |
| Orrery          | Pack: true sizes and tilt               | Pack: gears, dial, arm                               | Pack: how the arm and the wheel go together             | Profile: `orrery` dresses it in brass, walnut and a red pointer | Film: the speed, and how much the distance is shortened is for the film to say |
| Moon in the sky | Pack: the same Moon                     | Profile: `moon-in-sky`                               | Profile: how far it shines through                      | Profile: its halo and its own sunlight                          | Film: how large it hangs, and where                                            |
| Moor            | None                                    | Profile: `moor`, with its hills and pines            | None                                                    | Profile                                                         | Film: how much grass, and whether there is a village                           |
| Cottage, stone  | None                                    | Profile: `cottage`, `stone`                          | None                                                    | Profile                                                         | The moor places them                                                           |
| Lantern         | None                                    | Profile: `lantern`                                   | Profile: its glow                                       | Profile                                                         | Film                                                                           |
| Night cloud     | None                                    | Profile: `night-cloud`, a bank or a long streak      | Profile: how far it has drifted                         | Profile: the surfaces `cloud-bank` and `cloud-streak`           | Film: where it hangs, how wide, and how fast it drifts                         |
| Floor           | None                                    | Profile: `floor`. It was drawn inside the turnaround | None                                                    | Profile: the surface `floor`                                    | Film                                                                           |
| Workshop        | None                                    | Profile: one `workshop`, where there were two        | None                                                    | Profile                                                         | Film: the height of the shelf, and which of two arrangements stands on it      |

## Everything else

| Old piece                                                                               | Now                                                                                                    | Owner                 |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------- |
| Enamel, felt, walnut, brass, leather, fibre, glass bead, glow                           | Recipes in `blender/look/surfaces`. Brass became `metal`, and glass bead `bead`                        | Profile               |
| Light of the workshop at night, of Moon and lamp, of deep space, of a model on a bench  | `workshop`, `moon-and-lamp`, `space`, `workbench` in `profile.json`                                    | Profile               |
| The portrait, bench and vista lenses                                                    | The framings `portrait`, `bench`, `distant`, `vista`, and `sheet` for the turnaround's cameras         | Profile               |
| Settle, cruise, snap                                                                    | Curves                                                                                                 | Engine, in `standard` |
| Drift                                                                                   | `wander`, for anyone who writes a movement. Blender's own noise could not be repeated outside it       | Engine, in `standard` |
| A dip before a move, and a blink                                                        | Inside Pip's `notice`, and his verb `blink`                                                            | Profile               |
| A camera that arcs, a subject kept to one side, a flame that wavers, a wheel that idles | The verbs `arc`, `aside`, `flicker`, `spin` of the pack `staging`. They were written into shots before | Pack                  |
| A cloud that slides across the sky                                                      | The verb `slide` of the pack `staging`, which moves any control at a steady speed                      | Pack                  |

## Nothing is left to move

All 35 are above. Each was compared with its original: movements by their numbers, frame by frame, and everything else in a scene drawn beside the original's, in `first-scenes.md`. The cottage and the village were the last to be seen: they stand in the valley behind Pip, in the view over it.

Three more pieces are in no list, and are not moved, on purpose:

| Piece                                                                                | Why it stays                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The old 2D stage and its simpler Three.js models, in `toolkit/stage` of the old film | The Blender pieces above replace them. They are in the archive's source, in `packages/stage/src`, where they differ from the old film's copies in the names they import by and one comment. They went with the old engine, on 18 December 2026 |
| The film's own shots                                                                 | They belong to that film: what each says, when, and how Pip acts in it. In the view over the valley he turns his head on one word; the copy here notices the Moon instead, with his own verbs                                                  |
| The film's own numbers inside the pieces                                             | Left behind as the film's: where each thing stands, how large the Moon is drawn, how fast the clouds go. The showcase and the sheet state their own                                                                                            |

## The voice of the first film, as a draft

Nobody has chosen a voice for this look, so these settings are written down here and are **not** in `profile.json`, where a command could record with them.

| Setting                             | Value                                                     |
| ----------------------------------- | --------------------------------------------------------- |
| Model                               | `eleven_multilingual_v2`                                  |
| Seed                                | 271828                                                    |
| Stability, similarity, style, speed | 0.5, 0.75, 0.1, 1.1                                       |
| Speaker boost                       | On                                                        |
| Intention                           | Calm and curious. Short sentences, one idea each, no hype |
