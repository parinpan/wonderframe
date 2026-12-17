import { annotate, at, attend, moveCamera, production, reveal, run } from '@wonderframe/core'
import { shot } from './assets'

export default production('padlock', {
  maximumSeconds: 20,
  shots: [
    shot('inside', {
      set: 'set.workshop',
      cast: { lock: 'instrument.padlock' },
      say: 'inside',
      camera: { on: 'lock.case', framing: 'wide' },
      beats: [
        at('start', reveal('lock.case', { as: 'cutaway' })),
        at({ cue: 'start', plusSeconds: 0.7 }, attend('lock.works')),
        at('pins', moveCamera('lock.works', 'explain')),
        at(
          'jam',
          annotate('lock.shear-line', 'pins-cross', { side: 'below' }),
          run('lock.turn', { to: 'blocked', seconds: 0.2 }),
        ),
        at({ cue: 'jam', plusSeconds: 0.25 }, run('lock.turn', { to: 'home', seconds: 0.25 })),
        at({ cue: 'jam', plusSeconds: 0.7 }, run('lock.turn', { to: 'blocked', seconds: 0.2 })),
        at({ cue: 'jam', plusSeconds: 0.95 }, run('lock.turn', { to: 'home', seconds: 0.25 })),
      ],
    }),
    shot('wrong-key', {
      set: 'set.workshop',
      cast: { lock: { id: 'instrument.padlock', options: { key: 'wrong' } } },
      say: 'wrong-key',
      begin: { 'lock.open-case': 'open' },
      camera: { on: 'lock.works', framing: 'detail' },
      beats: [
        at('push', run('lock.key', { to: 'in' })),
        at('wrong', attend('lock.shear-line'), annotate('lock.shear-line', 'still-crossing', { side: 'below' })),
        at('stuck', run('lock.turn', { to: 'blocked', seconds: 0.2 })),
        at({ cue: 'stuck', plusSeconds: 0.25 }, run('lock.turn', { to: 'home', seconds: 0.25 })),
        at({ cue: 'stuck', plusSeconds: 0.65 }, run('lock.turn', { to: 'blocked', seconds: 0.2 })),
        at({ cue: 'stuck', plusSeconds: 0.9 }, run('lock.turn', { to: 'home', seconds: 0.25 })),
      ],
    }),
    shot('right-key', {
      set: 'set.workshop',
      cast: { lock: 'instrument.padlock' },
      say: 'right-key',
      begin: { 'lock.open-case': 'open' },
      camera: { on: 'lock.works', framing: 'explain' },
      beats: [
        at('push', run('lock.key', { to: 'in' })),
        at(
          'gap',
          attend('lock.shear-line'),
          annotate('lock.shear-line', 'gaps-line-up', { side: 'below', seconds: 1.6 }),
        ),
        at('turn', run('lock.turn', { to: 'open' }), attend('lock.works')),
        at({ cue: 'turn', plusSeconds: 0.6 }, moveCamera('lock.body', 'hero', { seconds: 1.1 })),
        at('open', run('lock.shackle', { to: 'open' })),
        at({ cue: 'open', plusSeconds: 0.4 }, run('lock.swing', { to: 'aside' })),
      ],
    }),
  ],
})
