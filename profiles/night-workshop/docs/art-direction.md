# Art direction: the Night Workshop

**Status:** the owner has approved the world, its materials, its lighting and Pip's design. Performance, camera and words are provisional until they say so in chat.

This describes one look. It applies to a film only if its `project.json` chooses this profile.

## The idea

A puppet film shot by lamplight. The world has been built by hand, at night, by someone who loves it, and a small wool creature called Pip, who wears a viewfinder, may look at it with us.

The idea does three jobs. It makes the abstract touchable. It makes honesty natural, because a model is openly a model. And it has its own face: the studios we admire mostly draw in flat vector; here we build, light and photograph.

## The standard

The benchmark is a professionally produced animated film. A frame is done when all of these are true:

1. Cover the captions. The picture still says what the shot is about.
2. Shrink it to 200 pixels wide. The subject still reads at once.
3. Name the light. Every light has a source in the story: a moon, a lamp, a window, a sun.
4. Nothing is a primitive. Every object has bevels, a surface that has been touched, and a reason for its proportions.
5. Someone is home. If Pip is in shot, you can tell what Pip feels from the pose alone.
6. The facts are right, and anything bent is admitted on screen.

## Surfaces

The families are in `blender/night_workshop/materials.py`. A new subject gets a new colour, not a new family.

| Family | Used for                                                            |
| ------ | ------------------------------------------------------------------- |
| Enamel | Painted bodies, dials, markers. Deep colour, soft shine, worn edges |
| Felt   | Walls, land, clothes. Real fibres in close-up                       |
| Metal  | Brass for anything that moves or measures, nickel for steel         |
| Walnut | Benches, shelves, stands                                            |
| Glow   | Flames and filaments only                                           |

Plaster, wool and leather existed in this look before and will return when a project needs them.

## Colour

The palette is `palette.py`. Indigo night and petrol walls recede; lamp amber comes forward. **Vermilion belongs to Pip and to the one thing the viewer must follow.** Use it for nothing else.

## Light

Cool light from the sky, warm light from human hands, and the subject where they meet. Shadows keep some blue; they never go black. Put a rim on every silhouette that overlaps a dark background.

## Camera

Long lenses (50 to 85 mm), shallow focus, and one slow move per shot with a reason. Change angle, size and place between shots; never hold one locked camera across an explanation. Choose the height that lets the subject be seen.

## Performance

Pip acts before the narrator explains. Build every pose in layers: alive (breath, sway, scarf), then the intention, then the reaction. Dip before a big move, overshoot, settle. Blink on a head turn and on a thought. Eyes and brows lead, the body follows.

## Words

Captions sit at the top of the safe area, two lines at most, and light up word by word. Find the machine in the idea before reaching for a label, and land the movement on the word that names it.

## What we learned from Kurzgesagt

We studied how they work, not how their films look. From [their process page](https://kurzgesagt.org/youtube/) and a [transcript of their 2020 video about it](https://www.lingq.com/sv/l%C3%A4r-dig-engelska-online/courses/689474/how-to-make-a-kurzgesagt-video-in-120-4887128/):

- They report about 1,200 hours per video, with illustration and animation taking 8 to 12 weeks each.
- The script comes first, goes through about a dozen drafts, and is checked by experts.
- The whole film is sketched before anything is finished. Important scenes get more effort.
- The recorded narration sets the animators' timing.

We found no published rules of theirs for colour, light or camera, so these are our own. **Never copy their characters, palette, layouts or flat vector look.**
