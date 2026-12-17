import { expect, test } from 'vitest'
import { refuseExperiments } from '../src/commands'

test('a film cannot be exported in a look its project did not choose', () => {
  expect(() => refuseExperiments({ profile: 'another' })).toThrow('--profile is for looking')
  expect(() => refuseExperiments({})).not.toThrow()
})
