# Creative direction of the first, real-time episode

> Superseded for new work by [the Night Workshop art direction](art-direction.md). Kept because `packages/stage` still uses it.

**Nothing here is approved.** These are working defaults, so that the first video could be made. `STYLE_STATUS` in `packages/style/src/status.ts` stays `'provisional'` until the owner approves an identity.

All of it lives in `packages/style`, apart from character geometry. Changing a colour, light, lens, typeface or curve there restyles every episode without rebuilding a model.

| Area           | Provisional default                                                          | Where                                  |
| -------------- | ---------------------------------------------------------------------------- | -------------------------------------- |
| Idea           | Handmade models in a night observatory, seen through a viewfinder            | this page                              |
| Colour         | Ink and petrol night, chalk text, brass for "look here", clay for characters | `palette.ts`                           |
| Materials      | Matte and tactile, almost no shine; texture comes from real relief           | `materials.ts`                         |
| Light          | One hard warm key, one soft tinted fill; shadows never fully black           | `lighting.ts`                          |
| Camera         | Long lenses; slow, deliberate moves; pull-backs to show scale                | `lens.ts`, `Shot`                      |
| Motion         | Ease out of rest and settle; no bounce                                       | `motion.ts`                            |
| Type           | Bricolage Grotesque, bundled locally (OFL)                                   | `typography.ts`                        |
| Voice          | Calm, curious, short sentences                                               | `voice.ts`                             |
| Framing device | Rounded viewfinder with brass corners                                        | `Viewfinder` in `packages/stage`       |
| Guide          | Pip, a small walking viewfinder                                              | `packages/assets/blender/build_pip.py` |

## Principles that hold whatever the look

1. Real geometry, stylised surface. Shape, size and motion are measured; colour and finish are ours.
2. If a picture bends reality, it says so on screen.
3. One idea per scene, and one brass thing to look at.
4. Original work only. Other studios can inspire the standard, never the characters, layouts or palette.

## Decisions waiting for approval

1. **Palette:** ink, petrol, chalk, brass and clay?
2. **Pip:** the idea, the shape, the name, and whether there is a guide character at all?
3. **Finish:** the matte model look, or something flatter, glossier or more textured?
4. **Typeface:** Bricolage Grotesque?
5. **Viewfinder:** should it become the signature device?
6. **Narrator:** which voice, and how warm or formal?
