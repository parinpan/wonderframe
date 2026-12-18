# Pip's scenes, beside their originals

Pip at the orrery, Pip on the moor as the moonlight rises, the view from behind the Moon, and the view over the valley are the showcase of this profile, in `films/showcase`, and its benchmark. Pip's character sheet is a film of its own, in `films/sheet`. None of them is a new film to publish.

## How close they are

Each was drawn at final quality with the original's own camera, light, sway and timing, so that only the things themselves could differ.

| Scene           | Copy against the original | The original against itself, with other sampling noise | Against itself, repeated exactly |
| --------------- | ------------------------- | ------------------------------------------------------ | -------------------------------- |
| Moor            | 48.3, 49.8 and 50.3 dB    | 38.5 to 40.0 dB                                        | 65 to 66 dB                      |
| Orrery          | 53.8, 53.8 and 53.6 dB    | 40.8 to 41.1 dB                                        | 65 to 66 dB                      |
| Behind the Moon | 59.7 and 59.3 dB          | 36.1 dB                                                | 65 to 66 dB                      |
| Over the valley | 51.6, 52.4 and 51.0 dB    | 41.4 dB                                                | 66.5 and 66.6 dB                 |
| Character sheet | 34.8 to 46.1 dB           | 34.9 to 46.0 dB                                        | 65.8 to 67.6 dB                  |

- **So a copy is not the same picture.** It is closer to the original than a change of noise is, and farther than a plain repeat. What differs is noise, in fur and fine detail. The colour of the whole frame is within 0.0002.
- The moor was compared again after the review's fixes, and did not move. The other two were compared just before them. The fixes did not change the showcase's own pictures of those scenes, except that the orrery's Moon comes to rest 0.75 degrees further on.
- Pip's acting is the original's: every joint on every frame within 0.00001 degrees, given the original's noise. Following the real, measured Moon, his head is within 0.04 degrees.
- His idle sway uses the engine's own noise, so it is as strong and as fast as before, and not the same.
- Frames of him repeat at 65.3 dB or better, in any order and alone. The usual mark of 60 dB holds for films with him.

### The view over the valley, and the character sheet

These were compared last, and bring in the pieces that nothing had shown before: the night cloud, the wide lens, the cottages and the village, the light `workbench` and the floor.

- **The valley** was drawn at frames 0, 57 and 114 of the original, with its camera, its four lamps and its air, Pip's pose on every frame worked out by the original's own code, the lantern's flicker and the clouds where they were. The original was drawn again in the old engine to measure it against itself; that render and the protected plate are 66.5 dB apart, and the copy is 51.6 and 52.4 dB from the plate. What differs is noise in the grass and the fur, and a thin line at the Moon's edge.
- **Its first try was wrong:** the Moon was built at the coarsest of its detail, where the original used the finest, and the copy was 43.7 dB away. The difference picture showed it as craters and a ring at the edge. The showcase now asks for the finest, as the original did.
- **The sheet** was drawn from the original's four cameras, front, three-quarter, back and face, at its size of 900 by 900, with its light, its bloom and Pip still. Here the noise does not fall the same way in the two engines, and nobody has found why, so a copy is as far from the original as another seed of noise is, and the numbers can say no more than that. By eye, side by side and in a picture of their differences at full size, only fur and grain differ.
- The colour of the whole frame is within 0.0004 in every pair.

## What only a person can judge

Movement at full speed, whether his idle sway feels like him, and sound. Nobody has looked at those. Nor has anyone judged the showcase's view over the valley as a picture: see below.

## How they are staged now

Their cameras are the profile's framings and not the originals' positions, so they fit the safe area and leave room for words.

- **The orrery is smaller than it was,** and much bench is empty below it. That is the price of keeping it inside the safe area while the camera moves. A film of its own would stage it better.
- The Moon of the orrery idles, makes one trip and coasts to a stop. The original's timing was used only for the pairs above.
- The view from behind the Moon moves slowly and nothing else happens. It is longer than the limit for stillness, and the film says why.
- **The view over the valley is higher in the picture than it was.** The original put Pip low, with the village beside him, and that would put most of him outside the safe area. So the camera frames his head at eye level, and the grass in front of him hides most of the village. He notices the Moon on one word and smiles on the last, where the original turned his head. The Moon hangs lower, further right and smaller than in the original, because the words sit at the top in this profile and covered it. The lower half of the picture is grass.
- **The character sheet** goes around him once, from his front to his back, under the light `workbench`, with a small drawing of the camera's path. It holds still longer than the limit, and says why.

## Speed and memory

On this Mac, on battery. The last column is the old engine, measured the same day.

| Scene           | Draft, a frame | Final, a frame | Memory | Final in the old engine | Memory in the old engine |
| --------------- | -------------- | -------------- | ------ | ----------------------- | ------------------------ |
| Orrery          | 0.70 s         | 6.3 s          | 3.9 GB | 7.2 to 8.5 s            | 2.8 to 3.3 GB            |
| Moor            | 1.06 s         | **12.5 s**     | 3.0 GB | 13.1 to 14.1 s          | 2.7 to 2.8 GB            |
| Behind the Moon | 0.29 s         | 2.5 s          | 4.5 GB | 3.9 to 5.5 s            | 4.1 GB                   |

The orrery and the Moon are smaller in the picture than they were, which is part of why they are faster. Under the original's cameras the new engine took 7.5 to 8.8 s, 13.7 to 13.9 s and 3.9 to 5.7 s: the same speed as before.

**The moor misses two objectives:** 10 s for a final frame, and 3 minutes for a draft of ten seconds, which would take 5.3. It is a close-up of fur, and the old engine was no faster.

Over 300 frames without stopping, the orrery took the same time a frame from start to end, and used less memory at the end than at frame 50.
