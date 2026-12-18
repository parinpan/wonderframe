# Roadmap

What the engine and its shared parts still need, in the order a film would feel it. Nothing here is built. Each item says what is decided, what is measured, and what it waits for. What one look still needs is in that profile's own roadmap.

## Speed

The objectives are in `docs/performance.md`. **The owner has not confirmed them,** so a miss is reported, not failed.

| Miss or gap                                                     | Measured                                                                            | Next                                                                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| A final frame of a close-up of fur takes longer than 10 s       | 12.5 s, where the engine before took 13 to 14 s                                     | Measure where the time goes, in Blender, before changing anything. Never by lowering quality                             |
| A draft of ten seconds of that close-up takes longer than 3 min | 5.3 min                                                                             | The same                                                                                                                 |
| Memory grows by more than 10% over 300 frames                   | 48%, levelling off by frame 50 and then flat to frame 600                           | Decide with the owner whether the objective should measure growth after warming up                                       |
| Dragging a control and seeing it move                           | An open Blender answers in 0.2 to 0.6 s; each command starts a new one at about 2 s | A renderer _session_: one optional part of the contract that keeps a scene loaded and takes new values. No scene changes |
| An engine edit draws every gallery preview again                | 133 s for 78 previews, with the frames cached                                       | Keys that cover only the engine code a preview reaches, once the import follower can say so                              |
| Gallery pictures are full size                                  | About 2.8 MB each                                                                   | Smaller pictures, if the page is still useful at that size                                                               |

## Approval stops

The owner chose **five stops for every film**, each needing their own words in chat:

1. the facts, with their sources
2. the script
3. the recorded narration
4. a storyboard timed to that voice
5. the draft

Approving a script allows **one recording** of it. Any further take needs a new yes, because recording costs money. The final then renders by itself.

**Today** `wf final` refuses what is not locked and committed, and a default nobody approved. Nothing records the five stops. **Next:** a stop is a file beside the film that names what was approved, its hash and when. A changed script makes its approval and every stop after it stale, as a changed shot makes its lock stale. `wf narrate` refuses without an approved script, and `wf final` without all five. Only the owner's words in chat may write one, so the command that writes it must ask them.

## Review page

The owner chose **one local page per film**, on their own computer, to read before each stop:

- a plain-language briefing
- each claim with its source and how sure it is, what is disputed and what was left out
- the script, the narration, the storyboard and the draft, as each exists

**Today** the gallery writes such a page for resources, and `review-facts` checks claims. **Next:** `wf review <project>` writes the page from what the film already holds, with nothing new to declare. It shows which stop is next and what changed since the last one. Pictures load as the page is scrolled, as in the gallery.

## Sound

Every film so far has had a voice and nothing else. Music and sound effects need **one change to the engine**, because every film will share how sound is mixed:

- a sound is a source on the timeline, as a picture layer is, with a volume that any movement can write
- the mix is worked out by the engine, so a renderer only plays it, and the lock covers it
- loudness is measured and held to a standard that the profile states, as it states the size of words
- what a film may play, and from where, is recorded as its pictures are, with its licence

Nobody can judge sound from here. A person must listen to every draft.

## Also waiting

- **Name tags for real people** on screen: the owner asked for research into what reads best. Whatever is chosen is a profile's look, and the engine needs only a kind of layer for it.
- **Length:** the owner asked for about 90 seconds unless a film says otherwise, and at most 120, which should be configurable. Today a profile states the most, in `pacing.maximumSeconds`, and a film may set its own. Nothing aims for a length, and nothing warns before recording that a script will run long.
- **Archive on independent storage,** before the first engine's code can be removed.
- **The stage's own camera controls share names with a resource's controls.** A resource with a control called like one of them cannot be the subject of a shot.
- **A new version of Blender alone does not draw the gallery again,** as no file in the repository changes. A final notices it.
