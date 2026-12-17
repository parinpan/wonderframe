---
name: wf-onboard
description: Bring something that already exists into Wonderframe's library - an asset out of a finished film or an old engine, a model made elsewhere, a movement, a set, a light. Splits it into components, finds the owner of each, leaves the film's own choices behind, and proves that it still looks the same. Use before moving or copying any asset between a project, a profile and a pack.
---

# Bring something into the library

For something new, start at step 2. To change the engine itself on the way, follow `wf-develop` as well.

## 1. Measure the original first

- Render two or three stills of it **twice**, with whatever made it. How far the two runs differ is the mark that a copy has to meet. Put them in a temporary folder. Never touch a finished film.
- Fur lies by the first frame that a process draws, so draw frame 0 first, in the same process.
- Note the seconds a frame and the memory. Open every still at full size.

## 2. Split it into components, and find the owner of each

Never ask who owns the *object*. List its parts in this table, and ask "Who owns what" in `docs/architecture.md` of each one:

| Component | Ask | Usual owner |
| --- | --- | --- |
| Measured data, maps, sources | Is it a fact about the world? | A pack |
| Shape, mechanism, what its parts may do | Would it work in any look? | A pack, or a profile if the design is that world's |
| What its surfaces are **for** | | Whoever owns the shape |
| What they are **made of**, colours, strength of light | Could a viewer call it taste? | The profile |
| Acting, the way it moves | Is it this character's manner? | The profile |
| Where it stands, how large, when it moves, how fast | Would the next film want another? | The film |

Write the table down, one line for each thing that is moved. One that is left behind gets a line too, with the reason.

## 3. Separate what came from one film

Go through every number in the old code. For each, ask: **which film was this tuned for?**

- A place, size, angle, time or speed chosen for one shot stays with the film. Give the resource a control, an option or a mark instead.
- Two settings that films really chose become named options, such as `low` and `high`. Give none a default, unless you can write the reason and the owner approves it.
- A control's positions are places that mean something, never one shot's numbers.
- What a part is called says what it is *for*. `stand`, not `walnut`.

## 4. Record where it comes from

`sources` and `licence` in `resource.json`, for the shape and for each data file. If you cannot say where something came from, stop and ask the owner.

## 5. Adapt it

- **Copy, never move.** The original stays as it was, so that there is something to compare with.
- Keep the shape, the numbers of the material and the order in which random numbers are drawn. Change only who says them.
- If it needs something that the contracts cannot say, describe the need without naming this asset. Would a film that does not exist yet need it? Then extend the contract through `wf-develop`. Otherwise find a way within the contract.
- Two copies of nearly the same thing become one with options. Neither film's picture may change.

## 6. Compare

Under **the same camera, light and pose**, so that only the thing itself can differ:

1. Numbers first: every control on every frame against the original's, before any picture.
2. Then pairs of stills, at final quality. A pair passes when it is about as alike as the original is to itself.
3. Where it is not, find out why before accepting it. Draw the difference as a picture: an outline means shape or camera, a whole surface means colour or light, specks mean noise or fur.
4. Open both at full size and look at them side by side. A number does not see a missing smile.

## 7. Finish

- It is in the profile's showcase, so that it can be seen, measured and compared again.
- `resource.json` says what it is for in words that somebody would search for.
- `npm run check:full` passes, and the old films' checksums are as they were.
- Give the owner the table, the pairs, and every number that a viewer could call a choice. Only they can approve those.
