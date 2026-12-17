import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  access,
  appendFile,
  link,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Compositor, Drawing, ExtensionContext, Profile, Project, Renderer } from '@wonderframe/core'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ProjectFolder } from '../src/project-folder'
import { Studio } from '../src/studio'
import { writeWhole } from '../src/write-whole'
import { compositor, FORMAT, makeProject, PROFILE, renderer } from './support/stand-ins'

const real = await vi.importActual<typeof import('../src/write-whole')>('../src/write-whole')
vi.mock('../src/write-whole', async (original) => {
  const { writeWhole: whole } = await original<typeof import('../src/write-whole')>()
  return { writeWhole: vi.fn(whole) }
})

/** An invented film and an invented pack, in a Git repository of their own. */
let scratch = ''
const run = promisify(execFile)
const FILM = 'tea'
const PACK = 'extensions/pack-wares'
const CUP = `${PACK}/resources/cup`
const FINAL = 'out/tea-final.mp4'
/** Exactly, so that a time can be put back as it was. */
const A_SECOND = 1_700_000_000

beforeEach(async () => {
  scratch = await realpath(await mkdtemp(join(tmpdir(), 'wonderframe-finals-')))
  await makeProject(scratch)
  await write('.gitignore', 'out\ncache\n*.secret\n')
  await write(`${CUP}/cup.txt`, 'a cup')
  await utimes(at(`${CUP}/cup.txt`), A_SECOND, A_SECOND)
  await write(
    `${CUP}/resource.json`,
    JSON.stringify({
      summary: 'A cup',
      licence: 'invented',
      parts: { whole: 'All of it', lid: 'None' },
      surfaces: {},
      forms: { sketch: './cup.txt' },
    }),
  )
  await changeFilm(({ shots: [boil, wait] }) => {
    const [stage] = wait?.layers ?? []
    if (!boil || !wait || !stage) throw new Error('the stand-in film has two shots')
    return [boil, { ...wait, layers: [{ ...stage, cast: { kettle: { id: 'wares/cup' } } }] }]
  })
  await git('init', '--quiet')
  await commit()
})
afterEach(() => rm(scratch, { recursive: true }))

const at = (path: string) => join(scratch, path)
const isThere = (path: string) =>
  access(at(path)).then(
    () => true,
    () => false,
  )

async function write(path: string, text: string): Promise<void> {
  await mkdir(join(at(path), '..'), { recursive: true })
  await writeFile(at(path), text)
}

type Shot = { seconds?: number; layers: { cast?: object; note?: string }[] } & Record<string, unknown>

async function changeFilm(change: (film: { shots: Shot[] }) => Shot[]): Promise<void> {
  const file = `${FILM}/production.json`
  const film = JSON.parse(await readFile(at(file), 'utf8'))
  await write(file, JSON.stringify({ ...film, shots: change(film) }))
}

async function git(...args: string[]): Promise<string> {
  // A commit hook tells Git where to look, and this must look here.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  const who = ['-c', 'user.name=Nobody', '-c', 'user.email=nobody@example.com', '-c', 'commit.gpgsign=false']
  return (await run('git', ['-C', scratch, ...who, ...args], { env })).stdout.trim()
}

async function commit(): Promise<void> {
  await git('add', '--all')
  await git('commit', '--quiet', '--allow-empty', '--no-verify', '--message', 'As it is')
}

interface Choices {
  readonly profile?: Profile
  readonly format?: Project['format']
  readonly renderer?: Renderer
  readonly compositor?: Compositor
  readonly packVersion?: string
  /** What `wf` calls the film. */
  readonly called?: string
}

async function studio(chosen: Choices = {}): Promise<Studio> {
  const { profile = PROFILE, format = FORMAT, packVersion = '1.0.0' } = chosen
  const { library } = await makeProject(join(scratch, 'cache/elsewhere'))
  const folder = new ProjectFolder(FILM, scratch, chosen.called)
  const wares = { name: 'pack-wares', folder: at(PACK), version: packVersion, because: "the film's pack" }
  const project: Project = {
    id: FILM,
    profile,
    profileFolder: scratch,
    format,
    language: 'en',
    renderers: [{ name: 'any', part: chosen.renderer ?? renderer() }],
    compositor: chosen.compositor ?? compositor(),
    narrator: null,
    owners: [
      { name: 'wares', folder: at(PACK) },
      { name: FILM, folder: folder.path },
    ],
    packages: [wares],
    meanings: {},
    vocabulary: {},
    reviews: [],
    library,
    players: {},
    notes: [],
  }
  return new Studio(folder, project, { root: scratch, cacheFolder: at('cache'), outputFolder: at('out') })
}

/** The same part, without the one method that a lock needs. */
function mute<Part extends Renderer | Compositor>(part: Part): Part {
  return {
    ...part,
    start: (context: ExtensionContext) => ({ ...part.start({ ...context, owners: [] }), madeFrom: undefined }),
  }
}

/** Locked and committed, so that a final may be made. */
async function settled(): Promise<void> {
  await (await studio()).lock()
  await commit()
}

const refusalOf = async (chosen: Choices = {}) => {
  const said = await (await studio(chosen)).final().then(
    () => 'nothing',
    (error: Error) => error.message,
  )
  return said
}

describe('a final', () => {
  test('is made of exactly what is locked and committed, and a receipt says what that was', async () => {
    await settled()
    expect(await (await studio()).final()).toEqual([at(FINAL)])
    const receipt = JSON.parse(await readFile(at(`${FINAL}.receipt.json`), 'utf8'))
    const hashOf = async (path: string) =>
      createHash('sha256')
        .update(await readFile(at(path)))
        .digest('hex')
    expect(receipt).toMatchObject({
      film: FILM,
      file: 'tea-final.mp4',
      commit: await git('rev-parse', 'HEAD'),
      sha256: await hashOf(FINAL),
      lock: await hashOf(`${FILM}/production.lock.json`),
    })
    // Nobody's name, and no path into their computer.
    expect(JSON.stringify(receipt)).not.toContain(scratch)
  })

  test('may be single frames, each with a receipt', async () => {
    await settled()
    expect(await (await studio()).final([3, 40])).toEqual([at('out/final-0003.png'), at('out/final-0040.png')])
    expect(await isThere('out/final-0040.png.receipt.json')).toBe(true)
    await expect((await studio()).final([4000])).rejects.toThrow('there is no frame 4000')
  })

  test('is refused to a film that was never locked', async () => {
    expect(await refusalOf()).toContain('never locked; run wf lock tea')
    expect(await isThere('out')).toBe(false)
  })

  test('is refused before everything is committed', async () => {
    await (await studio()).lock()
    expect(await refusalOf()).toContain('not committed: tea/production.lock.json')
    await commit()
    await write(`${PACK}/new.ts`, '')
    expect(await refusalOf()).toContain(`not committed: ${PACK}/new.ts`)
    await rm(at(`${PACK}/new.ts`))
    await write('README.md', 'Anything')
    await write(`${PACK}/docs/notes.txt`, 'Anything')
    expect(await refusalOf()).toBe('nothing')
  })

  test('is refused when Git was told to ignore what it is drawn from', async () => {
    await write(`${CUP}/cup.secret`, 'a cup')
    await write(
      `${CUP}/resource.json`,
      (await readFile(at(`${CUP}/resource.json`), 'utf8')).replace('cup.txt', 'cup.secret'),
    )
    await settled()
    expect(await refusalOf()).toContain(`not in Git: ${CUP}/cup.secret`)
  })

  test('is refused when what it is drawn from was edited, even in a folder that is usually beside the point', async () => {
    await write(`${CUP}/test/cup.txt`, 'a cup')
    const definition = await readFile(at(`${CUP}/resource.json`), 'utf8')
    await write(`${CUP}/resource.json`, definition.replace('./cup.txt', './test/cup.txt'))
    await commit()
    await appendFile(at(`${CUP}/test/cup.txt`), '!')
    await (await studio()).lock()
    await git('add', `${FILM}/production.lock.json`)
    await git('commit', '--quiet', '--message', 'Only the lock')
    expect(await refusalOf()).toContain(`not committed: ${CUP}/test/cup.txt`)
  })

  test('is not told by a commit hook that another repository is meant', async () => {
    await settled()
    vi.stubEnv('GIT_DIR', at('nowhere'))
    vi.stubEnv('GIT_INDEX_FILE', at('nowhere/index'))
    try {
      expect(await refusalOf()).toBe('nothing')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('is refused when Git was told to ignore what it is worked out from', async () => {
    await settled()
    await write('.gitignore', 'out\ncache\n*.secret\ntea/production.json\n')
    await git('rm', '--cached', '--quiet', `${FILM}/production.json`)
    await commit()
    expect(await refusalOf()).toContain(`not in Git: ${FILM}/production.json`)
  })

  test('is refused where there is no Git at all', async () => {
    await settled()
    await rm(at('.git'), { recursive: true })
    expect(await refusalOf()).toContain('nothing here is committed')
  })

  describe.each([
    ['a renderer', { renderer: mute(renderer()) }],
    ['a compositor', { compositor: mute(compositor()) }],
  ])('where %s cannot say what it makes pictures from', (_, chosen) => {
    test('is refused, and a lock too', async () => {
      expect(await refusalOf(chosen)).toContain('stand-in cannot say what it makes pictures from')
      await expect((await studio(chosen)).lock()).rejects.toThrow('cannot say what it makes')
    })

    test('leaves stills to look at', async () => {
      const said = vi.spyOn(console, 'log').mockImplementation(() => undefined)
      try {
        await expect((await studio(chosen)).stills([3], 'final')).resolves.toHaveLength(1)
        expect(said.mock.calls.flat().join('\n')).toContain('only to look at: stand-in cannot say')
      } finally {
        said.mockRestore()
      }
    })
  })
})

describe('what changes a picture keeps a film from being a final', () => {
  const { type, colour } = PROFILE
  const looks: Record<string, [Choices, string]> = {
    'a new size for captions': [
      { profile: { ...PROFILE, type: { ...type, captions: { ...type.captions, px: 41 } } } },
      'the type, colours, volume, format or length changed',
    ],
    'shorter phrases in captions': [
      { profile: { ...PROFILE, type: { ...type, captions: { ...type.captions, longestPhrase: 12 } } } },
      'boil: its words, voice, timing or arrangement changed',
    ],
    'labels that wrap elsewhere': [
      { profile: { ...PROFILE, type: { ...type, labels: { ...type.labels, widthPx: 60 } } } },
      'boil: its words, voice, timing or arrangement changed',
    ],
    'another colour': [{ profile: { ...PROFILE, colour: { ...colour, ink: '#000001' } } }, 'colours'],
    'a louder voice': [
      { profile: { ...PROFILE, speech: { ...PROFILE.speech, volume: 0.9 } } },
      'the type, colours, volume, format or length changed',
    ],
    'another format': [{ format: { ...FORMAT, width: 1081 } }, 'format'],
    'another version of a tool': [{ renderer: renderer([], '4H') }, 'pencil is 4H, and was 2B'],
  }
  test.each(Object.entries(looks))('%s', async (_, [chosen, why]) => {
    await settled()
    expect(await refusalOf(chosen)).toContain(`not as it was locked: `)
    expect(await refusalOf(chosen)).toContain(why)
  })

  const edits: Record<string, [() => Promise<unknown>, string]> = {
    'a shot that takes longer': [
      () => changeFilm(({ shots }) => shots.map((shot) => (shot.seconds ? { ...shot, seconds: 2.4 } : shot))),
      'wait: its words, voice, timing or arrangement changed',
    ],
    'other words': [
      () => write(`${FILM}/words/en.json`, '{"boil": "Lift the {lid}cover.", "lid": "The lid"}'),
      'boil:',
    ],
    'one letter of a label': [
      () => write(`${FILM}/words/en.json`, '{"boil": "Lift the {lid}lid.", "lid": "The lit"}'),
      'boil: its words',
    ],
    'what a thing is drawn from': [
      () => appendFile(at(`${CUP}/cup.txt`), '!'),
      `wait/stage: its files changed\n  not as it was locked: ${CUP}/cup.txt was edited (wait/stage)`,
    ],
    'a shot that is gone': [() => changeFilm(({ shots }) => shots.slice(0, 1)), 'wait: is gone'],
  }
  test.each(Object.entries(edits))('%s', async (_, [edit, why]) => {
    await settled()
    await edit()
    await commit()
    expect(await refusalOf()).toContain(why)
  })

  test('also when it is a title card, which has nothing to draw', async () => {
    const card = (seconds: number) => ({
      id: 'card',
      layers: [],
      seconds,
      beats: [{ cue: 'start', actions: [{ verb: 'write', words: 'lid', at: 'top', seconds: 1 }] }],
    })
    const titles = { px: 80, weight: 600, lineHeight: 1, letterWidth: 0.5, widthPx: 900 }
    const profile = { ...PROFILE, type: { ...PROFILE.type, titles } }
    await changeFilm(({ shots }) => [...shots, card(2)])
    await (await studio({ profile })).lock()
    await commit()
    expect(await refusalOf({ profile })).toBe('nothing')
    await changeFilm(({ shots }) => [...shots.slice(0, 2), card(2.5)])
    await commit()
    expect(await refusalOf({ profile })).toContain('card: its words, voice, timing or arrangement changed')
  })
})

describe('what changes no picture', () => {
  test('never keeps a film from being a final', async () => {
    await settled()
    const profile: Profile = structuredClone(PROFILE)
    const framings = { ...PROFILE.layers.stage.framings, other: { around: 9, above: 1, focal: 5, fstop: 8, fill: 0.5 } }
    const other: Profile = { ...profile, version: '9.0.0', layers: { stage: { framings } }, bindings: {} }
    await write(`${PACK}/resources/spoon/resource.json`, '{"nonsense": true}')
    await changeFilm(({ shots }) => shots.map((shot) => ({ ...shot, note: 'Only for people.' })))
    await commit()
    expect(await refusalOf({ profile: other, packVersion: '1.0.1' })).toBe('nothing')
  })

  test('and locking again leaves the file as it was', async () => {
    await settled()
    const before = await readFile(at(`${FILM}/production.lock.json`), 'utf8')
    expect(await (await studio()).lock()).toEqual([])
    expect(await readFile(at(`${FILM}/production.lock.json`), 'utf8')).toBe(before)
  })
})

describe('a film that changes while it is drawn', () => {
  /** Does something after the pictures were asked for, and before the film is delivered. */
  const meanwhile = (work: () => Promise<unknown>): Compositor => {
    const { start, ...rest } = compositor()
    return {
      ...rest,
      start: (context) => ({
        ...start(context),
        prepare: async () => {
          await work()
          const picture = (file: string) => writeFile(file, 'another picture')
          return { video: picture, still: picture, storyboard: picture }
        },
      }),
    }
  }

  const changes: Record<string, [() => Promise<unknown>, string]> = {
    'that stays changed': [() => appendFile(at(`${CUP}/cup.txt`), '!'), 'cup.txt was edited'],
    'and back again': [
      async () => {
        await write(`${CUP}/cup.txt`, 'a mug')
        await write(`${CUP}/cup.txt`, 'a cup')
      },
      `written to meanwhile: ${CUP}/cup.txt`,
    ],
    'and back again by an editor that keeps the time': [
      async () => {
        const file = at(`${CUP}/cup.txt`)
        for (const text of ['a mug', 'a cup']) {
          await write(`${CUP}/cup.new`, text)
          await rename(at(`${CUP}/cup.new`), file)
        }
        await utimes(file, A_SECOND, A_SECOND)
      },
      `written to meanwhile: ${CUP}/cup.txt`,
    ],
    'in a commit of its own': [commit, 'there is another commit now'],
    'and is locked again': [
      async () => {
        await appendFile(at(`${CUP}/cup.txt`), '!')
        await (await studio({ packVersion: '1.0.1' })).lock()
      },
      'not committed: tea/production.lock.json',
    ],
  }
  test('but only linked, as a picture is to be served, is published', async () => {
    await settled()
    expect(await refusalOf({ compositor: meanwhile(() => link(at(`${CUP}/cup.txt`), at('cache/served.txt'))) })).toBe(
      'nothing',
    )
  })

  test('never leaves an old receipt beside a new picture', async () => {
    await settled()
    await (await studio()).final()
    vi.mocked(writeWhole).mockImplementation(async (file, text) =>
      file.endsWith('.receipt.json') ? Promise.reject(new Error('the disk is full')) : real.writeWhole(file, text),
    )
    try {
      await expect((await studio({ compositor: meanwhile(async () => undefined) })).final()).rejects.toThrow('full')
    } finally {
      vi.mocked(writeWhole).mockImplementation(real.writeWhole)
    }
    expect(await readFile(at(FINAL), 'utf8')).toBe('another picture')
    expect(await isThere(`${FINAL}.receipt.json`)).toBe(false)
  })

  test.each(Object.entries(changes))('%s is not published', async (_, [change, why]) => {
    await settled()
    await (await studio()).final()
    const receipt = await readFile(at(`${FINAL}.receipt.json`), 'utf8')
    const said = await refusalOf({ compositor: meanwhile(change) })
    expect(said).toContain('changed while it was drawn, so it was not published')
    expect(said).toContain(why)
    expect(await readFile(at(FINAL), 'utf8')).toBe('a picture')
    expect(await readFile(at(`${FINAL}.receipt.json`), 'utf8')).toBe(receipt)
  })
})

describe('a lock', () => {
  test('says what is new each time', async () => {
    expect(await (await studio()).lock()).toEqual(['locked for the first time'])
    await changeFilm(({ shots }) => shots.map((shot) => (shot.seconds ? { ...shot, seconds: 3 } : shot)))
    expect((await (await studio()).lock()).join('\n')).toContain('wait: its words, voice, timing or arrangement')
  })

  test('waits until whoever changed a shared thing raised its version', async () => {
    await settled()
    const before = await readFile(at(`${FILM}/production.lock.json`), 'utf8')
    await appendFile(at(`${CUP}/cup.txt`), '!')
    await expect((await studio()).lock()).rejects.toThrow('wares/cup changed, and wares is still 1.0.0')
    expect(await readFile(at(`${FILM}/production.lock.json`), 'utf8')).toBe(before)
    await expect((await studio({ packVersion: '1.1.0' })).lock()).resolves.toContain(
      `${CUP}/cup.txt was edited (wait/stage)`,
    )
  })

  test('also when only what the thing promises changed', async () => {
    await settled()
    const definition = await readFile(at(`${CUP}/resource.json`), 'utf8')
    await write(`${CUP}/resource.json`, definition.replace('"A cup"', '"A tall cup"'))
    await expect((await studio()).lock()).rejects.toThrow('wares/cup changed')
  })

  test('is asked for by the name that wf knows the film by', async () => {
    expect(await refusalOf({ called: 'kitchen/tea' })).toContain('it was never locked; run wf lock kitchen/tea')
  })

  test('replaces one that cannot be read, and says so', async () => {
    await settled()
    await write(`${FILM}/production.lock.json`, '{ "film": ')
    expect(await refusalOf()).toContain('the lock cannot be read')
    expect((await (await studio()).lock()).join()).toContain('this one replaces it, compared with nothing')
    expect(await (await studio()).lock()).toEqual([])
  })

  test("asks for no version of the film's own things", async () => {
    await settled()
    await appendFile(at(`${FILM}/resources/kettle/kettle.txt`), '!')
    await expect((await studio()).lock()).resolves.not.toEqual([])
  })
})

describe('stills to compare', () => {
  test('are made whatever state the film is in, say why they are no finals, and get no receipt', async () => {
    const said = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try {
      const files = await (await studio()).stills([3], 'final')
      expect(files).toEqual([at('cache/stills/test/1/final-0003.png')])
      expect(said.mock.calls.flat().join('\n')).toContain('only to look at: it was never locked')
      expect(await readdir(at('cache/stills/test/1'))).toEqual(['final-0003.png'])
      expect(await isThere('out/final-0003.png')).toBe(false)
      await write(`${FILM}/production.lock.json`, 'not a lock')
      // The next ones are kept apart, to compare with these.
      expect(await (await studio()).stills([3], 'final')).toEqual([at('cache/stills/test/2/final-0003.png')])
      expect(said.mock.calls.flat().join('\n')).toContain('only to look at: the lock cannot be read')
    } finally {
      said.mockRestore()
    }
  })
})

/** Has measured everything before, so nothing has to be measured to know. */
function remembering(): Renderer {
  const { start, ...rest } = renderer()
  return {
    ...rest,
    start: (context) => {
      const session = start(context)
      const survey = (drawing: Drawing) => session.survey(drawing, { isCalibrated: false })
      const pictures = async () => ({
        source: { player: 'frames', files: {}, isKept: true, data: null },
        standing: [],
      })
      return { ...session, kept: { survey, places: async () => undefined, pictures } }
    },
  }
}

describe('wf explain', () => {
  test('names the state of the lock, where each value comes from and what was chosen for the film', async () => {
    const choices = { summary: 'Tea', keywords: [], profile: 'test', format: 'any/square', language: 'en' }
    const tools = { renderers: ['any'], compositor: 'any', narrator: null, reviews: [], packs: ['wares'] }
    const overrides = [{ profile: 'test', path: 'type.captions.px', value: 44, why: 'the kettle is small' }]
    await write(`${FILM}/project.json`, JSON.stringify({ id: FILM, ...choices, ...tools, overrides }))
    await write('profile.json', JSON.stringify(PROFILE))
    await write(`${FILM}/RULES.md`, 'Never pour milk first.')
    await write(`${PACK}/skills/brew/SKILL.md`, 'How to brew')
    const profile = structuredClone(PROFILE)
    profile.type.captions.px = 44
    const explain = async (...terms: string[]) => (await studio({ profile, renderer: remembering() })).explain(terms)

    expect(await explain('lock')).toContain('never locked; a final needs wf lock tea')
    await (await studio({ profile })).lock()
    expect(await explain('lock')).toContain('Lock\n  holds')
    expect(await (await studio({ profile })).explain(['lock'])).toContain('run wf survey tea')
    const all = await explain()
    expect(all).toContain('type.captions.px = 44  ← this film, instead of 40: the kettle is small')
    expect(all).toContain('type.labels.px = 30  ← test')
    expect(all).toContain("pack-wares 1.0.0: the film's pack")
    expect(all).toContain('tea/RULES.md')
    expect(all).toContain(`${PACK}/skills/brew/SKILL.md`)
    expect(all).toContain('wares/cup, in wait')
    expect(all).toContain('the usual time of "kettle.lid" = 0.5: It is how lids are lifted. (approved 2026-12-17)')
    expect(await explain('captions', 'px')).not.toContain('labels')

    await appendFile(at(`${CUP}/cup.txt`), '!')
    expect(await explain('lock')).toContain('no longer holds: ')
    await write(`${FILM}/production.lock.json`, '{ "film": ')
    expect(await explain('lock')).toContain('no longer holds: the lock cannot be read')
  })

  test('still gives the rules of a film that cannot be made yet', async () => {
    const choices = { summary: 'Tea', keywords: [], profile: 'test', format: 'any/square', language: 'en' }
    const tools = { renderers: ['any'], compositor: 'any', narrator: null, reviews: [], packs: ['wares'] }
    await write(`${FILM}/project.json`, JSON.stringify({ id: FILM, ...choices, ...tools }))
    await write('profile.json', JSON.stringify(PROFILE))
    await write(`${FILM}/RULES.md`, 'Never pour milk first.')
    await changeFilm(({ shots }) => shots.map((shot) => ({ ...shot, say: 'nothing' })))
    const said = await (await studio()).explain([])
    expect(said).toContain('It cannot be made yet')
    expect(said).toContain('tea/RULES.md')
  })
})
