# Art direction: the Night Workshop

**Status: provisional.** Nothing here is the approved identity until the owner says so. When they do, change `status` to `"approved"` on each resource they accept, and nowhere else.

## The idea

Every Wonderframe film looks like a puppet film shot by lamplight. The universe has been built by hand, at night, by someone who loves it: a Moon cast in plaster, an Earth of glazed enamel and felt, planets that ride on brass arms. A small wool creature called Pip wears a viewfinder and looks at it all with us.

The idea does three jobs. It makes the abstract touchable. It makes honesty natural, because a model is openly a model. And it looks like nobody else: the studios we admire mostly draw in flat vector; we build, light and photograph.

## The standard

The benchmark is a professionally produced animated film. **A finished render is not a finished film.** A frame is done when all of these are true:

1. Cover the captions. The picture still says what the shot is about.
2. Shrink it to 200 pixels wide. The subject still reads at once.
3. Name the light. Every light has a source in the story: a moon, a lamp, a window, a sun.
4. Nothing is a primitive. Every object has bevels, a surface that has been touched, and a reason for its proportions.
5. Someone is home. If Pip is in shot, you can tell what Pip feels from the pose alone.
6. The science is right, and anything bent is written on screen.

## Surfaces

Five families, all in `kit/materials.py`. A new subject gets a new colour, not a new family.

| Family             | Used for                                                                       |
| ------------------ | ------------------------------------------------------------------------------ |
| Plaster            | The Moon and other bare worlds. Relief is measured; pigment settles in hollows |
| Enamel             | Seas, dials, Pip's hood. Deep colour, soft shine, worn edges                   |
| Felt and wool      | Land, hills, clothes, Pip. Real fibres in close-up                             |
| Brass              | Anything that moves or measures                                                |
| Walnut and leather | Benches, shelves, boots                                                        |

## Colour

The palette is `kit/palette.py`. Indigo night and petrol walls recede; lamp amber comes forward. **Vermilion belongs to Pip and to the one thing the viewer must follow** (the pointer on the Moon). Use it for nothing else.

## Light

Cool light from the sky, warm light from human hands, and the subject where they meet. Shadows keep some blue; they never go black. Put a rim on every silhouette that overlaps a dark background.

## Camera

Long lenses (50 to 85 mm), shallow focus, and one slow move per shot with a reason. Change angle, size and place between shots; never hold one locked camera across an explanation. Choose the height that lets the mechanism be seen: the first bench shot hid the Moon behind Earth until the camera rose.

## Performance

Pip acts before the narrator explains. Build every pose in layers: `alive` (breath, sway, scarf), then the intention, then the reaction. Dip before a big move, overshoot, settle. Blink on a head turn and on a thought. Eyes and brows lead, the body follows.

## Explaining

Find the machine in the idea. Arrows and labels are a last resort; the orrery shows tidal locking because its arm holds the Moon still, which is the lesson. One idea per shot. Where a word is the idea, land the movement on that word.

## Vertical frame

1080 by 1920, 30 fps. Type and anything essential stay inside `verticalFrame.safeArea`: x 120, y 288, 768 by 960.

| Platform | Top | Bottom | Left | Right                        | Basis                                                                                                    |
| -------- | --- | ------ | ---- | ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| TikTok   | 240 | 660    | 120  | 120, or 180 beside the icons | Third-party reading of the official template                                                             |
| Reels    | 269 | 672    | 65   | 65                           | [Meta's ad guide](https://www.facebook.com/business/ads-guide/update/video/instagram-reels)              |
| Shorts   | 288 | 672    | 48   | 192                          | [Google Ads Help](https://support.google.com/google-ads/answer/9128498); the right margin is third-party |

These are advertising specifications, checked in December 2026. No platform publishes margins for ordinary posts, so the rectangle is cautious. Scenery should still fill the whole frame.

Captions sit at the top of the safe area, two lines at most, and light up word by word. Put a face, a movement or a question on screen in the first second.

## What we learned from Kurzgesagt

We studied how they work, not how their films look. From [their process page](https://kurzgesagt.org/youtube/) and a [transcript of their 2020 video about it](https://www.lingq.com/sv/l%C3%A4r-dig-engelska-online/courses/689474/how-to-make-a-kurzgesagt-video-in-120-4887128/):

- They report about 1,200 hours per video, with illustration and animation taking 8 to 12 weeks each.
- The script comes first, goes through about a dozen drafts, and is checked by experts.
- The whole film is sketched, with its metaphors and transitions, before anything is finished. Important scenes get more effort.
- The recorded narration sets the animators' timing. Most art is drawn fresh for its line of script.
- The team reviews the work together every few days until it feels right.

Our adaptation: lock facts and script first, sketch everything, spend effort unevenly, design each composition for its line, and review moving pictures, not status lights. We found no published rules of theirs for colour, light or camera, so ours are our own. **Never copy their characters, palette, layouts or flat vector look.**

## Renderer

We rendered the same Earth and Moon in both Blender engines on an M4 Pro. Eevee took 10.7 s including setup; Cycles took about 5 s a frame once its kernels were compiled (the first run spent about two minutes compiling). Eevee left grain in the atmosphere and lit the night side of it.

**Cycles renders every film plate.** Full shots with grass, fur and motion blur take about 12 to 22 s a frame. Use `--draft` for blocking, at about one second a frame. Three.js stays for the earlier real-time episodes and quick studies.

## Why the first episode fell short

- It explained with arrows and labels, like a slide.
- Light was flat, so nothing had weight or distance.
- Earth was two flat colours with no air. Pip was assembled primitives with dots for eyes.
- Three shots in a row used one locked camera.
- It was horizontal, with nothing happening in the first second.
