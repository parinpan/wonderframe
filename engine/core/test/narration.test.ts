import { describe, expect, it } from 'vitest'
import { NarrationScript, SceneSpeech } from '../src'

const SECONDS_PER_CHARACTER = 0.1

function evenSpeech(text: string) {
  const starts = Array.from({ length: text.length }, (_, index) => index * SECONDS_PER_CHARACTER)
  return {
    text,
    requestHash: 'test',
    audioFile: null,
    durationSeconds: text.length * SECONDS_PER_CHARACTER,
    characterStartSeconds: starts,
    characterEndSeconds: starts.map((start) => start + SECONDS_PER_CHARACTER),
  }
}

describe('NarrationScript', () => {
  it('strips markers and points each cue at the word after it', () => {
    const script = new NarrationScript('The {spin}gate {far-side}hides.')
    expect(script.spokenText).toBe('The gate hides.')
    expect(script.cues).toEqual([
      { name: 'spin', characterIndex: 4 },
      { name: 'far-side', characterIndex: 9 },
    ])
  })

  it.each([
    ['a repeated cue', 'A {x}b {x}c'],
    ['an unclosed marker', 'A {x b'],
    ['an invalid name', 'A {Bad Name}b'],
    ['a cue with nothing after it', 'A b{x}'],
  ])('rejects %s', (_, text) => {
    expect(() => new NarrationScript(text)).toThrow()
  })
})

describe('SceneSpeech', () => {
  it('does not count the silence recorded after the last word', () => {
    const recorded = { ...evenSpeech('Hi.'), durationSeconds: 1.4, characterEndSeconds: [0.1, 0.2, 1.4] }
    expect(new SceneSpeech(recorded).durationSeconds).toBeCloseTo(0.35)
  })
})

describe('SceneSpeech captions', () => {
  const length = { longest: 48, shortest: 14 }
  const captions = (text: string) =>
    new SceneSpeech(evenSpeech(text)).captionPhrases(length).map((phrase) => phrase.text)

  it.each([
    [
      'breaks at a pause',
      "But if it didn't, we'd see every part of it.",
      ["But if it didn't,", "we'd see every part of it."],
    ],
    ['runs a short opener on', 'Instead, it turns once.', ['Instead, it turns once.']],
    [
      'splits a long phrase evenly, with no word left alone',
      "Water's weight slowed its turn until the two matched.",
      ["Water's weight slowed its", 'turn until the two matched.'],
    ],
  ])('%s', (_, text, expected) => {
    expect(captions(text)).toEqual(expected)
  })

  it('lays out words at once, however long a profile lets a line be', () => {
    const speech = new SceneSpeech(evenSpeech('Nothing is in a hurry.'))
    const [phrase] = speech.captionPhrases({ longest: 1e12, shortest: 1 })
    expect(phrase?.text).toBe('Nothing is in a hurry.')
  })
})
