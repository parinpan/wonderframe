import {
  type Action,
  Catalogue,
  ControlSchema,
  type Curve,
  type CutShot,
  defineVerb,
  gather,
  type Library,
  type Loaded,
  type MeasuredPlaces,
  type Phrase,
  PhraseSchema,
  ProductionCompiler,
  type Resource,
  type Score,
  type Verb,
} from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { stagePen } from '../src'
import { gate, gateFilm, only, room, slideOf, stageOf, style, words } from './support/gate-film'
import { standard } from './support/standard'

/* Movements that the engine never heard of, added the way a pack, a profile or one film would. */

const FPS = style.format.fps
/** A shot's first value is for one frame before it opens. */
const at = (frame: number) => frame + 1

const { slide } = gate.definition.controls
const swinging: Resource = {
  ...gate,
  definition: {
    ...gate.definition,
    controls: {
      slide,
      sway: { ...slide, mix: 'add' },
      stretch: { ...slide, mix: 'multiply', default: { ...slide.default, start: 'open' } },
    },
  },
}
const catalogue = new Catalogue([swinging, room])

const nothing = { actions: [], layers: [], curves: [] }
const on = z.strictObject({ target: ControlSchema })

/** Writes one layer, with or without saying when something happens. */
const layering = (valueAt: Parameters<ReturnType<Score['control']>['layer']>[0], isSeen = false): Verb =>
  defineVerb({
    data: on,
    play: ({ target }, score) =>
      score.control(target).layer(valueAt, isSeen ? { frame: score.heard, length: FPS } : undefined),
  }) as unknown as Verb

const knock: Phrase = PhraseSchema.parse({
  summary: 'Tries, and springs back',
  blanks: { control: 'text', against: 'text', back: 'text', hitSeconds: 'number', backSeconds: 'number' },
  steps: [
    { actions: [{ verb: 'run', target: '{control}', to: '{against}', seconds: '{hitSeconds}' }] },
    {
      afterSeconds: ['{hitSeconds}'],
      actions: [{ verb: 'run', target: '{control}', to: '{back}', seconds: '{backSeconds}' }],
    },
  ],
})

interface Extra {
  readonly verbs?: Record<string, Verb>
  readonly phrases?: Record<string, Phrase>
  readonly curves?: Record<string, Curve>
}

function withStandard({ verbs = {}, phrases = {}, curves = {} }: Extra): Loaded {
  return {
    layers: standard.layers,
    verbs: new Map([...standard.verbs, ...Object.entries(verbs)]),
    phrases: new Map(Object.entries(phrases)),
    curves: new Map([...standard.curves, ...Object.entries(curves)]),
  }
}

/** One silent shot, two seconds long at least, in which these actions happen after a second, or another time. */
function play(actions: readonly Action[], extra: Extra = {}, plusSeconds = 1): CutShot {
  const beats = actions.length > 0 ? [{ cue: 'start', plusSeconds, actions: [...actions] }] : []
  const film = gateFilm({ say: undefined, seconds: 2, beats })
  const compiler = new ProductionCompiler(catalogue, style, withStandard(extra))
  return only(compiler.compile(film, words, { speech: {} }))
}

const sway = (shot: CutShot) => stageOf(shot).controls.gate?.sway ?? []

describe('phrases', () => {
  const action = {
    verb: 'yard/knock',
    control: 'gate.slide',
    against: 'open',
    back: 'shut',
    hitSeconds: 0.2,
    backSeconds: 0.5,
  }

  test('a phrase is the same as writing its actions out', () => {
    const spelledOut = [
      { verb: 'run', target: 'gate.slide', to: 'open', seconds: 0.2 },
      { verb: 'yard/later', target: 'gate.slide' },
    ]
    const later = defineVerb({
      data: on,
      play: ({ target }, { control, curve, early }) =>
        control(target).move({ frame: early + 6, length: 15, to: 0, curve: curve('settle') }),
    }) as unknown as Verb
    const expected = play(spelledOut, { verbs: { 'yard/later': later } })
    expect(play([action], { phrases: { 'yard/knock': knock } })).toEqual(expected)
  })

  test.each([0, 0.05, 0.25, 1.25, 1.1])('it can begin at any time, such as %s s into a shot', (plusSeconds) => {
    const knocking = { ...action, hitSeconds: 0.25 }
    const track = slideOf(play([knocking], { phrases: { 'yard/knock': knock } }, plusSeconds))
    const hit = track.indexOf(1) - 1
    const early = Math.max(0, Math.round(plusSeconds * FPS) - Math.round(style.pacing.anticipationSeconds * FPS))
    expect(hit).toBe(early + Math.round(0.25 * FPS))
    expect(track.at(-1)).toBe(0)
  })

  test('blanks are filled inside lists too', () => {
    const told: unknown[] = []
    const listing = defineVerb({
      data: z.strictObject({ targets: z.array(ControlSchema) }),
      play: ({ targets }) => void told.push(targets),
    }) as unknown as Verb
    const both = PhraseSchema.parse({
      summary: 'x',
      blanks: { one: 'text' },
      steps: [{ actions: [{ verb: 'list', targets: ['{one}', 'gate.sway'] }] }],
    })
    play([{ verb: 'both', one: 'gate.slide' }], { verbs: { list: listing }, phrases: { both } })
    expect(told[0]).toEqual(['gate.slide', 'gate.sway'])
  })

  test.each(['undeclared', 'constructor'])('it may not use a blank called %s that it never declares', (name) => {
    const steps = [{ actions: [{ verb: 'run', target: `{${name}}` }] }]
    expect(() => PhraseSchema.parse({ summary: 'x', blanks: {}, steps })).toThrow(`it uses {${name}}`)
  })

  test('it may name a curve by halves, and the curve is found', async () => {
    const steps = [{ actions: [{ verb: 'run', curve: '{how}' }] }]
    const library = shelf({ phrases: { go: PhraseSchema.parse({ summary: 'x', blanks: { how: 'text' }, steps }) } })
    expect([...(await gather({ ...nothing, actions: [{ verb: 'go', how: 'snap' }] }, library)).curves.keys()]).toEqual([
      'snap',
    ])
  })

  test('every blank must be filled, and only those', () => {
    const { hitSeconds: _, ...forgotten } = action
    const phrases = { 'yard/knock': knock }
    expect(() => play([{ ...forgotten, loudly: true }], { phrases })).toThrow(
      /loudly(.|\n)*hitSeconds|hitSeconds(.|\n)*loudly/,
    )
  })

  test('a phrase may not have a number of its own, because it would be one film talking to all', () => {
    const tuned = structuredClone(knock) as { steps: { actions: Record<string, unknown>[] }[] }
    Object.assign(tuned.steps[0]?.actions[0] ?? {}, { seconds: 0.2 })
    expect(() => PhraseSchema.parse(tuned)).toThrow('may not state a number')
  })

  test('a phrase may use others, but never itself', async () => {
    const using = (verb: string) => PhraseSchema.parse({ summary: 'x', blanks: {}, steps: [{ actions: [{ verb }] }] })
    const library = shelf({
      phrases: { one: using('two'), two: using('run'), loop: using('back'), back: using('loop') },
    })
    const gathered = await gather({ ...nothing, actions: [{ verb: 'one' }] }, library)
    expect([...gathered.phrases.keys()]).toEqual(['one', 'two'])
    expect([...gathered.verbs.keys()]).toEqual(['run'])
    await expect(gather({ ...nothing, actions: [{ verb: 'loop' }] }, library)).rejects.toThrow(
      '"loop" ends up using itself',
    )
  })
})

describe('curves', () => {
  test('an action may choose a curve that nobody here has heard of', () => {
    const late: Curve = (share) => (share < 1 ? 0 : 1)
    const run = { verb: 'run', target: 'gate.slide', to: 'open', seconds: 0.5, curve: 'yard/late' }
    const track = slideOf(play([run], { curves: { 'yard/late': late } }))
    expect([track[at(41)], track[at(42)]]).toEqual([0, 1])
    expect(() => play([run])).toThrow('there is no curve called "yard/late"')
  })
})

describe('a curve', () => {
  const run = { verb: 'run', target: 'gate.slide', to: 'open', seconds: 0.5, curve: 'mine' }
  const look = (curve: Curve) =>
    defineVerb({
      data: z.strictObject({}),
      play: (_, score) => stagePen(score, 'gate.bolt')?.attend('gate.bolt', { frame: 5, length: 5 }, curve),
    }) as unknown as Verb

  test('is never asked about the time before it starts', () => {
    const early = play([run], { curves: { mine: (share) => (share < 1 ? share - 1 : 1) } })
    expect(slideOf(early)[at(0)]).toBe(0)
  })

  test.each<[string, Curve, string]>([
    ['runs on for ever', (share) => share * share, '100'],
    ['stops half-way', (share) => Math.min(share, 0.5), '0.5'],
    ['gives no number', () => Number.NaN, 'NaN'],
  ])('that %s is refused, for a control and for the eye', (_, mine, reached) => {
    expect(() => play([run], { curves: { mine } })).toThrow(`never arrives: long after 1 it gives ${reached}`)
    expect(() => play([{ verb: 'look' }], { verbs: { look: look(mine) } })).toThrow('attention moves along a curve')
  })

  test('that has no value half-way is refused for the eye, as it is for a control', () => {
    const holed: Curve = (share) => (share < 1 ? Number.NaN : 1)
    expect(() => play([{ verb: 'look' }], { verbs: { look: look(holed) } })).toThrow('"attention" has no value')
  })
})

describe('layers', () => {
  const verbs = {
    breathe: layering((frame) => Math.sin(frame / 10)),
    lean: layering(() => 2),
    nod: layering((frame) => (frame > 30 ? 1 : 0), true),
    finish: layering((frame, { durationInFrames }) => (frame === durationInFrames - 1 ? 5 : 0)),
  }

  test('several writers add up, and others multiply', () => {
    const shot = play(
      [
        { verb: 'breathe', target: 'gate.sway' },
        { verb: 'lean', target: 'gate.sway' },
        { verb: 'lean', target: 'gate.stretch' },
        { verb: 'lean', target: 'gate.stretch' },
      ],
      { verbs },
    )
    expect(sway(shot)[at(20)]).toBeCloseTo(2 + Math.sin(2), 12)
    expect(stageOf(shot).controls.gate?.stretch?.[at(20)]).toBe(4)
  })

  test('a layer rides on a move', () => {
    const moves = [
      { verb: 'run', target: 'gate.sway', to: 'open', seconds: 0.5 },
      { verb: 'lean', target: 'gate.sway' },
    ]
    expect(sway(play(moves, { verbs })).at(-1)).toBe(3)
  })

  test('something that does one thing at a time refuses them', () => {
    expect(() => play([{ verb: 'lean', target: 'gate.slide' }], { verbs })).toThrow('does one thing at a time')
  })

  test('background movement neither lengthens a shot nor counts as something happening', () => {
    const still = play([])
    const idle = play([{ verb: 'breathe', target: 'gate.sway' }], { verbs })
    expect(idle.durationInFrames).toBe(still.durationInFrames)
    expect(idle.activity).toEqual(still.activity)
    const seen = play([{ verb: 'nod', target: 'gate.sway' }], { verbs }, 3)
    expect(seen.activity).toContainEqual({ frame: 90, length: FPS })
    expect(seen.durationInFrames).toBeGreaterThan(90 + FPS)
  })

  test('it may wait for the end of the shot, which nobody knows until everything is told', () => {
    const shot = play(
      [
        { verb: 'finish', target: 'gate.sway' },
        { verb: 'run', target: 'gate.slide', to: 'open', seconds: 3 },
      ],
      { verbs },
    )
    expect(sway(shot)[at(shot.durationInFrames - 1)]).toBe(5)
  })

  test('the camera is moved in the same way, around whatever view it has', () => {
    const shot = play(
      [
        { verb: 'lean', target: 'stage.orbit' },
        { verb: 'lean', target: 'stage.distance' },
      ],
      { verbs },
    )
    expect(Object.keys(stageOf(shot).around)).toEqual(['orbit', 'distance'])
    expect(stageOf(shot).around.orbit?.every((value) => value === 2)).toBe(true)
    expect(stageOf(play([])).around).toEqual({})
    const pushed = play([{ verb: 'run', target: 'stage.lens', to: 'home', seconds: 1, curve: 'settle' }])
    expect(stageOf(pushed).around.lens?.every((value) => value === 1)).toBe(true)
  })

  test('a control with no usual way to move must be told how', () => {
    expect(() => play([{ verb: 'run', target: 'stage.orbit', to: 'home', seconds: 1 }])).toThrow(
      'say how many "seconds" and which "curve"',
    )
  })
})

describe('a frame is the same however it came to be drawn', () => {
  test('a verb that counts its frames is caught', () => {
    let frames = 0
    const counts = layering(() => {
      frames += 1
      return frames
    })
    expect(() => play([{ verb: 'counts', target: 'gate.sway' }], { verbs: { counts } })).toThrow(
      'one: gate.sway came out differently the second time',
    )
  })

  test('so is one that rolls dice, and a curve that does', () => {
    const dice = layering(() => Math.random())
    expect(() => play([{ verb: 'dice', target: 'gate.sway' }], { verbs: { dice } })).toThrow('gate.sway')
    const run = { verb: 'run', target: 'gate.slide', to: 'open', curve: 'shaky' }
    expect(() => play([run], { curves: { shaky: () => Math.random() } })).toThrow('gate.slide')
  })

  test('so is one that only looks at its frames in order', () => {
    let highest = 0
    const climbs = layering((frame) => {
      highest = Math.max(highest, frame)
      return highest
    })
    const run = () => play([{ verb: 'climbs', target: 'gate.sway' }], { verbs: { climbs } })
    expect(run).toThrow('gate.sway came out differently')
  })

  test('so is one that carries something from one shot to the next', () => {
    const carrying = () => {
      let began: number | undefined
      return defineVerb({
        data: on,
        play({ target }, score) {
          began ??= score.heard
          const since = began
          score.control(target).layer((frame) => frame - since)
        },
      }) as unknown as Verb
    }
    const shot = (id: string, plusSeconds: number) => {
      const beats = [{ cue: 'start', plusSeconds, actions: [{ verb: 'carry', target: 'gate.sway' }] }]
      return gateFilm({ id, say: undefined, seconds: 2, beats }).shots
    }
    const film = { id: 'film', shots: [...shot('one', 0.5), ...shot('constructor', 1.5)] }
    const [first, afresh] = [
      withStandard({ verbs: { carry: carrying() } }),
      withStandard({ verbs: { carry: carrying() } }),
    ]
    const compile = () => new ProductionCompiler(catalogue, style, first, afresh).compile(film, words, { speech: {} })
    expect(compile).toThrow('one: gate.sway came out differently')
  })

  test('and one that gives no number at all', () => {
    const broken = layering(() => Number.NaN)
    expect(() => play([{ verb: 'broken', target: 'gate.sway' }], { verbs: { broken } })).toThrow(
      '"gate.sway" has no value on frame -1',
    )
  })
})

describe('a verb that misbehaves', () => {
  const misbehaving = (playing: Verb['play'], data: z.ZodObject = z.object({})) =>
    play([{ verb: 'odd' }], { verbs: { odd: { data, play: playing } as Verb } })

  test.each<[string, Verb['play'], string]>([
    [
      'fails',
      () => {
        throw new Error('no such luck')
      },
      'one: "odd" fails: no such luck',
    ],
    ['waits', async () => undefined, 'one: "odd" waits for something'],
    [
      'writes later',
      (_, score) => score.control('gate.sway').layer(() => score.place('gate.bolt')(0)[0]),
      '"odd" writes to the score after it was played',
    ],
    [
      'splits frames',
      (_, { control }) => control('gate.sway').move({ frame: 1.5, length: 2, to: 1, curve: () => 1 }),
      'use whole frames, from 0',
    ],
    [
      'starts before the shot',
      (_, { control }) => control('gate.sway').move({ frame: -3, length: 2, to: 1, curve: () => 1 }),
      'told to move on frame -3',
    ],
    [
      'follows what is not there',
      (_, score) => void score.place('gate.hinge'),
      '"gate.hinge" is not a part of anything here',
    ],
  ])('that %s is named', (_, playing, complaint) => {
    expect(() => misbehaving(playing)).toThrow(complaint)
  })

  test('cannot hide that a field was misspelled', () => {
    const odd = { data: z.object({ much: z.number().optional() }), play: () => undefined } as Verb
    expect(() => play([{ verb: 'odd', mcuh: 2 }], { verbs: { odd } })).toThrow('mcuh')
  })

  test('a word it waits for may come with seconds to add, and never falls before the shot', () => {
    const heard: number[] = []
    misbehaving((_, { frameOf }) => void heard.push(frameOf('start', 0.5), frameOf('start', -9)))
    expect(heard.slice(0, 2)).toEqual([FPS / 2, 0])
  })
})

describe('following', () => {
  const Late = 4
  const watch = defineVerb({
    data: z.strictObject({ target: ControlSchema, on: z.string(), late: z.number().optional() }),
    play({ target, on, late = Late }, score) {
      const place = score.place(on, { lateFrames: late })
      score.control(target).layer((frame) => place(frame - Late)[0])
    },
  }) as unknown as Verb
  const follow = { verb: 'watch', target: 'gate.sway', on: 'gate.bolt' }
  const First = -1 - Late
  const measured: MeasuredPlaces = {
    firstKey: First,
    tracks: { 'gate.bolt': Array.from({ length: 100 }, (_, index) => [First + index, 0, 0] as const) },
  }
  // It watches another gate: nothing may follow a part of itself.
  const two = (actions: readonly Action[], places?: MeasuredPlaces, verbs: Record<string, Verb> = {}) => {
    const cast = { gate: { id: 'library/gate' }, other: { id: 'library/gate' } }
    const film = gateFilm({ say: undefined, seconds: 2, cast, beats: [{ cue: 'start', actions: [...actions] }] })
    const compiler = new ProductionCompiler(catalogue, style, withStandard({ verbs: { watch, ...verbs } }))
    return only(compiler.compile(film, words, { speech: {}, ...(places && { places: { one: places } }) }))
  }
  const other = { ...follow, on: 'other.bolt' }
  const otherMeasured = { ...measured, tracks: { 'other.bolt': measured.tracks['gate.bolt'] ?? [] } }

  test('the first pass says what must be measured, and starts early enough for whoever is late', () => {
    const shot = two([other])
    expect(shot.wanted).toEqual({ stage: { targets: ['other.bolt'], firstKey: First } })
    expect(stageOf(shot).firstKey).toBe(First)
  })

  test('the longest delay decides how early to start', () => {
    expect(two([{ ...other, late: 9 }, other]).wanted.stage?.firstKey).toBe(-10)
  })

  test('a follower that makes no sense until it knows the place is not blamed for the first pass', () => {
    const near = defineVerb({
      data: on,
      play({ target }, score) {
        const place = score.place('other.bolt')
        score.control(target).layer((frame) => 1 / place(frame)[0])
      },
    }) as unknown as Verb
    const verbs = { near }
    const shot = two([{ verb: 'near', target: 'gate.sway' }], undefined, verbs)
    expect(shot.wanted.stage?.targets).toEqual(['other.bolt'])
    expect(() => two([{ verb: 'near', target: 'gate.sway' }], otherMeasured, verbs)).toThrow('has no value on frame 0')
  })

  test('the second pass uses the places it was given, late', () => {
    const shot = two([other], otherMeasured)
    expect(shot.wanted).toEqual({})
    expect(stageOf(shot).firstKey).toBe(-1)
    expect(sway(shot).slice(0, 3)).toEqual([-5, -4, -3])
  })

  test('asking for a frame that was never measured is an error, not a guess', () => {
    expect(() => two([{ ...other, late: 1 }], { ...otherMeasured, firstKey: -1 })).toThrow(
      'was not measured on frame -5',
    )
  })

  test('a place may be seen from a member, and is then another place to measure', () => {
    const glance = defineVerb({
      data: z.strictObject({ target: ControlSchema, seenFrom: z.string() }),
      play({ target, seenFrom }, score) {
        const place = score.place('other.bolt', { seenFrom })
        score.control(target).layer((frame) => place(frame)[0])
      },
    }) as unknown as Verb
    const from = (seenFrom: string) => [{ verb: 'glance', target: 'gate.sway', seenFrom }, other]
    const targets = ['other.bolt', 'other.bolt from gate']
    expect(two(from('gate'), undefined, { glance }).wanted.stage?.targets).toEqual(targets)
    const seen = Array.from({ length: 100 }, () => [0.5, 0, 0] as const)
    const places = { ...measured, tracks: { ...otherMeasured.tracks, 'other.bolt from gate': seen } }
    // Half from where the gate is, on top of where the bolt is in the world, four frames late.
    expect(sway(two(from('gate'), places, { glance })).slice(0, 2)).toEqual([-4.5, -3.5])
    expect(() => two(from('nobody'), undefined, { glance })).toThrow('cannot be seen from "nobody"')
  })

  test('what is followed may not ride on something that follows, and nor may whoever it is seen from', () => {
    const glance = defineVerb({
      data: z.strictObject({ target: ControlSchema, seenFrom: z.string() }),
      play({ target, seenFrom }, score) {
        const place = score.place('other.bolt', { seenFrom })
        score.control(target).layer((frame) => place(frame)[0])
      },
    }) as unknown as Verb
    const on = (cast: object, actions: readonly Action[]) => {
      const film = gateFilm({
        say: undefined,
        seconds: 2,
        cast: cast as never,
        beats: [{ cue: 'start', actions: [...actions] }],
      })
      const compiler = new ProductionCompiler(catalogue, style, withStandard({ verbs: { watch, glance } }))
      return () => compiler.compile(film, words, { speech: {} })
    }
    const gate = { id: 'library/gate' }
    const stacked = { gate, middle: { ...gate, on: 'gate.post' }, other: { ...gate, on: 'middle.post' } }
    // The other gate is two up from the one that follows its bolt.
    expect(on(stacked, [other])).toThrow('but "other" rides on "gate", which follows')
    const apart = { gate, other: gate, rider: { ...gate, on: 'gate.post' } }
    expect(on(apart, [other])).not.toThrow()
    expect(on(apart, [{ verb: 'glance', target: 'gate.sway', seenFrom: 'rider' }])).toThrow(
      'but "rider" rides on "gate"',
    )
    // Whoever follows may look from where it stands itself.
    expect(on(apart, [{ verb: 'glance', target: 'gate.sway', seenFrom: 'gate' }])).not.toThrow()
  })

  test('two things cannot follow each other, and nothing can follow itself', () => {
    const back = { verb: 'watch', target: 'other.sway', on: 'gate.bolt' }
    expect(() => two([other, back])).toThrow('which follows something itself')
    expect(() => two([follow])).toThrow('which follows something itself')
  })
})

describe('what an action says', () => {
  test('an action that nobody offers, or that is told the wrong thing, is named', () => {
    expect(() => play([{ verb: 'yard/fly', target: 'gate.slide' }])).toThrow(
      'one: nothing here offers the action "yard/fly"',
    )
    expect(() => play([{ verb: 'run', target: 'gate.slide', to: 'open', secnds: 1 }])).toThrow(
      /"run" was not told properly(.|\n)*secnds/,
    )
  })
})

function shelf({ phrases = {} }: Extra): Library {
  return {
    names: [...standard.verbs.keys(), ...Object.keys(phrases)],
    curveNames: [...standard.curves.keys()],
    layerNames: [...standard.layers.keys()],
    layer: async (name) => standard.layers.get(name),
    verb: async (name) => standard.verbs.get(name),
    phrase: async (name) => phrases[name],
    curve: async (name) => standard.curves.get(name),
    afresh: () => shelf({ phrases }),
  }
}
