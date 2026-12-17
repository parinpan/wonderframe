# 11. The preview is the film, with what there is

**Before:** `wf preview` rendered the whole draft, which takes minutes, and then opened it. An edit meant starting again.

**Now:** it opens at once and draws nothing first. Words, sound, timing, drawings and everything drawn live are the film's own. For a 3D layer it shows the best picture that was drawn before. Storyboard pictures, then drafts, take their place as they arrive, and any edit starts this again.

- **It is compiled like every other version.** Nothing describes the film a second time, so nothing can disagree with it.
- **A renderer says what it has** through `kept.pictures`, and how near each picture is: `right`, `nearby`, `old` or `none`. The engine adds `guess`, for any layer of a shot that waits for something to be measured. The compositor marks all but the first.
- **A renderer can be told to stop,** whether it draws or measures. An edit ends what nobody wants any more. Frames that were finished stay, so going back to the old words finds them.
- **The engine keeps the order.** A window is asked for one thing at a time, so an old version that was slow cannot land on a new one.
- **What is said can change without the film.** `tell` reads nothing of the project, so a missing file can be reported however broken the project is.
- **The film arrives as a file beside its pictures,** which the page reads again. Remotion can pass on changed props itself, but it loads the page again and playing stops.
- **A changed picture or recording has a new name.** Browsers remember.

## Considered

- **Keeping Blender open,** so that a control could be dragged. Measured at 0.4 to 0.6 s a frame at draft quality (`docs/performance.md`). It needs a renderer session that stays alive and one more optional part in the contract. No scene would change.
- **Drawing the frame that is being looked at first.** Worth doing if waiting is ever felt. The window would have to tell the engine where it is.

## Limits

- Code and `project.json` are read once. The preview says when it must be opened again.
- A nearby picture does not move, and an old one moves as it did before the edit. Both are marked.
