# Extending Wonderframe

Packages depend in one direction: `core` and `style` know nothing about the rest; `assets` uses `core`; `stage` uses all three; episodes and `studio` use `stage`. `pipeline` is Node-only and never reaches the browser.

## Make a new episode

1. Copy `episodes/moon-same-side/` to `episodes/<id>/`, without `narration.json` and `narration/`. Rename the package in `package.json`, the id in `episode.ts` and the export in `index.ts`.
2. Add the package to `studio/package.json` and the episode to the list in `studio/src/root.tsx`, then run `npm install`.
3. Work through the skills: `wf-research`, `wf-script`, `wf-storyboard`, `wf-asset`, `wf-animate`, `wf-review`, `wf-render`.

A scene is data:

```ts
{
  id: 'locked',
  template: 'orbit',                       // decides which props are allowed
  props: { primary: 'earth', satellite: 'moon', spin: 'synchronous', /* … */ },
  narration: 'Instead, it {depart}turns exactly once for every trip around Earth.',
  leadInSeconds: 0.2,
  tailSeconds: 0.3,
  opening: 'cut',
}
```

`{depart}` becomes a frame number, taken from when the voice says "turns".

## Add a model

Write `library/<id>/manifest.json` and `blender/build_<id>.py` in `packages/assets`, then run `npm run wf assets <id>`. The id, its clips and its type then become available to every episode. See the `wf-asset` skill for conventions.

## Add a template

Add props to `templates/props.ts`, cues to `templateCues`, the component to `templates/`, and its case to `SceneTemplate`. Type-checking fails until all four agree.

## Add a narration provider

Implement `NarrationProvider` in `packages/pipeline/src/narration/`, add its name to `NarrationTrackSchema`, and choose it in `cli.ts`. It must return a start and end time for every character.

## Why renders are repeatable

Every pose is computed from the frame number. Fonts, models, audio and timings are local files, so rendering needs no network. ElevenLabs does not promise the same take twice, so recordings are kept with the episode and identified by a hash of the text, voice and settings.

## What each episode should leave behind

Before closing an episode, ask what it hard-coded that the next one will want, and move it into `assets`, `stage` or `style`. The first episode left Earth, the Moon, Pip with four clips, three templates, orbit and camera maths, and the viewfinder.
