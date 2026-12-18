import { join } from 'node:path'
import { WorkFolder } from '@wonderframe/cache'
import type { Cut, Project } from '@wonderframe/core'
import { Benchmark } from './benchmark'
import { cacheCommand } from './cache-command'
import { FinishedProject } from './finished-project'
import { drawWith, Gallery, GalleryFolder, showingFor } from './gallery'
import { Installed } from './installed'
import { timeJobs } from './job-times'
import { LivePreview } from './live-preview'
import { codeFromElsewhere } from './own-code'
import { ProjectFolder, spokenLines } from './project-folder'
import { finishedProjects, isFinished } from './protected-files'
import { RecordingSession } from './recording-session'
import { ResourceLibrary } from './resource-library'
import { Studio, type StudioPlaces } from './studio'
import { type Workspace, workspace } from './workspace'

export interface CommandOptions {
  readonly profile?: string | undefined
  readonly frames?: string | undefined
  readonly accept?: string | undefined
  readonly long?: string | undefined
  readonly keep?: string | undefined
  readonly jobs: boolean
  readonly calibrate: boolean
  readonly record: boolean
}

interface CommandRequest {
  readonly folder: ProjectFolder
  readonly project: Project
  readonly studio: Studio
  readonly places: StudioPlaces
  /** Everything typed after the project's name. */
  readonly details: readonly string[]
  readonly options: CommandOptions
  readonly where: Workspace
}

interface Command {
  /** Set when the result leaves the studio. A film leaves it only in the look its project chose. */
  readonly isExport?: true
  readonly usage: string
  readonly summary: string
  run(request: CommandRequest): Promise<void>
}

const NARRATION_TIMEOUT_MS = 120_000
const PROBLEMS_SHOWN = 10

/** Everything `wf` can do with a project. To add a command, add it here; the usage text follows. */
const COMMANDS: Readonly<Record<string, Command>> = {
  resources: {
    usage: '[terms]',
    summary: 'find resources that the project may use, and what each offers',
    async run({ project, details }) {
      const { found, wrong } = await new ResourceLibrary(project.owners).search(details)
      for (const { id, definition } of found) {
        console.log(`${id}\n  ${definition.summary}`)
        if ('from' in definition) console.log(`  dressed from ${definition.from}`)
        else {
          console.log(`  parts: ${Object.keys(definition.parts).join(', ')}`)
          console.log(`  controls: ${Object.keys(definition.controls ?? {}).join(', ') || 'none'}`)
        }
      }
      for (const complaint of wrong) console.log(`! ${complaint}`)
    },
  },
  check: {
    usage: '',
    summary: 'names, timing and facts, without starting a renderer; run it after every edit',
    async run({ studio, options }) {
      // In a look that is only being tried, an editor would be told of framings the film does not have.
      if (!options.profile) await studio.writeSchema()
      const { cut, unmeasured, unproven } = await studio.check()
      const unknown = [...unmeasured, ...unproven]
      if (unknown.length === 0) console.log(`${lengthOf(cut)}, nothing wrong`)
      else
        console.log(
          `${lengthOf(cut)}; names and timing are right. Not measured yet: ${unknown.join(', ')}; run wf survey`,
        )
    },
  },
  explain: {
    usage: '[terms]',
    summary: 'every value, thing, default, rule and skill that a film is made with, and where each comes from',
    async run({ studio, details }) {
      console.log(await studio.explain(details))
    },
  },
  survey: {
    usage: '[--calibrate]',
    summary: 'compile, then check every shot through the camera, without rendering',
    async run({ studio, options }) {
      const { cut, surveys } = await studio.survey({ isCalibrated: options.calibrate })
      const slowest = Math.max(0, ...surveys.map((survey) => survey.seconds))
      console.log(`${lengthOf(cut)}, all clear; slowest survey ${slowest} s`)
    },
  },
  board: {
    usage: '',
    summary: 'storyboard from the same declaration',
    async run({ studio }) {
      console.log(await studio.storyboard())
    },
  },
  narrate: {
    usage: '[--record]',
    summary: 'list lines without a recorded voice; --record speaks them, which may cost money',
    async run({ folder, project, places, options }) {
      if (!project.narrator) throw new Error(`${project.id} has no narrator; choose one in its project.json`)
      const lines = spokenLines(await folder.production(), await folder.words(project.language))
      const narrator = project.narrator.start({
        ...places,
        profile: project.profile,
        profileFolder: project.profileFolder,
      })
      const session = new RecordingSession(folder, narrator, lines)
      if (!options.record) {
        console.log(`not recorded yet: ${(await session.missing()).join(', ') || 'nothing'}`)
        return
      }
      const { recorded, reused } = await session.record(AbortSignal.timeout(NARRATION_TIMEOUT_MS))
      console.log(`recorded: ${recorded.join(', ') || 'none'}; reused: ${reused.join(', ') || 'none'}`)
    },
  },
  draft: {
    usage: '',
    summary: 'low-sample film with captions and labels',
    async run({ studio }) {
      console.log(await studio.draft())
    },
  },
  preview: {
    usage: '',
    summary: 'open a window that shows the film as it is, follows every edit, and draws what is missing',
    run: ({ folder, project, places }) => new LivePreview(folder.path, () => new Studio(folder, project, places)).run(),
  },
  lock: {
    usage: '',
    summary: 'write down exactly what the film is made from; a final refuses anything else',
    isExport: true,
    async run({ studio }) {
      console.log((await studio.lock()).join('\n') || 'nothing changed since it was last locked')
    },
  },
  final: {
    usage: '[--frames=10,200]',
    summary: 'full-quality film, or stills of it, from exactly what is locked and committed, with a receipt',
    isExport: true,
    async run({ studio, options: { frames } }) {
      console.log((await studio.final(frames === undefined ? undefined : framesIn(frames))).join('\n'))
    },
  },
  frames: {
    usage: '--frames=10,200',
    summary: 'full-quality stills to look at and compare, whatever state the film is in',
    async run({ studio, options: { frames } }) {
      if (!frames) throw new Error('say which: --frames=10,200')
      console.log((await studio.stills(framesIn(frames), 'final')).join('\n'))
    },
  },
  open: {
    usage: '<shot>',
    summary: "save a shot in the renderer's own format",
    async run({ studio, details: [shot = ''] }) {
      console.log((await studio.open(shot)).join('\n'))
    },
  },
  gallery: {
    usage: 'framing=<name> light=<name> [owners]',
    summary: 'draw every resource it may use alone, and write a page of them',
    async run({ folder, project, places, details, options, where }) {
      const asked = Object.fromEntries(
        details.flatMap((detail) => (detail.includes('=') ? [detail.split('=', 2)] : [])),
      )
      const owners = details.filter((detail) => !detail.includes('='))
      const gallery = Gallery.at(places, project, folder, await showingFor(project, asked))
      const work = await WorkFolder.create(join(places.cacheFolder, 'gallery-work'))
      const draw = drawWith(async (shots) => {
        const film = new GalleryFolder(folder, shots)
        const studio = new Studio(film, await new Installed(where).open(film, options.profile), places)
        return studio.pictures('draft', await work.folder('pictures'))
      })
      const { page, drawn, unchanged, failed } = await gallery.update(owners, draw)
      console.log(`${drawn} drawn, ${unchanged} unchanged, ${failed} could not be drawn`)
      console.log(page)
    },
  },
  bench: {
    usage: '[--accept="why"] [--long=300] [--jobs]',
    summary:
      'time frames, and fail if slower than the baseline; --long draws one shot on and on; --jobs times commands',
    async run({ studio, folder, project, places, options }) {
      if (options.jobs) return console.table(await timeJobs(folder, project, places))
      const benchmark = new Benchmark(join(folder.path, 'benchmarks'), project.profile.id)
      if (options.long) {
        const run = await studio.endure('draft', countFrom(options.long))
        console.log(JSON.stringify(run))
        return benchmark.record([run])
      }
      const measured = [...(await studio.measure('draft')), ...(await studio.measure('final'))]
      console.table(measured.map(({ shot, quality, cost }) => ({ shot, quality, ...cost })))
      await benchmark.record(measured)
      if (options.accept) {
        const changed = await benchmark.accept(measured, options.accept)
        return console.log(changed.length > 0 ? `new baselines: ${changed.join(', ')}` : 'no baseline changed')
      }
      const problems = await benchmark.compare(measured)
      if (problems.length === 0) return
      throw new Error(`worse than the baseline:\n  ${problems.join('\n  ')}\nif that is right, --accept="why"`)
    },
  },
}

const VERIFY = { name: 'verify', usage: '[project]', summary: 'check that finished films are exactly as they were' }
const CACHE = {
  name: 'cache',
  usage: '[project] [--keep=20GB]',
  summary: 'how much each cache holds; --keep drops what was used longest ago',
}
const USAGE_COLUMN = 42

export function usage(): string {
  const line = (command: string, summary: string) => `${command.padEnd(USAGE_COLUMN)} ${summary}`
  return [
    ...Object.entries(COMMANDS).map(([name, { usage, summary }]) => line(`wf ${name} <project> ${usage}`, summary)),
    line(`wf ${VERIFY.name} ${VERIFY.usage}`, VERIFY.summary),
    line(`wf ${CACHE.name} ${CACHE.usage}`, CACHE.summary),
    '',
    'Add --profile=<name> to see a project in another look. It never replaces its own films.',
  ].join('\n')
}

export async function runCommand(
  [name = '', id, ...details]: readonly string[],
  options: CommandOptions,
  where: Workspace = workspace,
): Promise<void> {
  // Finished films have no choices left to load, so this is the one command that opens no studio.
  if (name === VERIFY.name) return verify(id ? [id] : await finishedProjects(where), where)
  // Caches belong to every film, and to films that are gone, so this one needs none named.
  if (name === CACHE.name) return cacheCommand(id, options.keep, where)
  const command = COMMANDS[name]
  if (!command) throw new Error(name ? `there is no command "${name}"\n${usage()}` : usage())
  if (!id) throw new Error(`name a project: wf ${name} <project> ${command.usage}`)
  const { folder: shelf, name: film } = where.shelfOf(id)
  const folder = new ProjectFolder(film, shelf, id)
  if (await isFinished(folder.path)) return readFinished(name, folder, where)
  if (command.isExport) await mayExport(id, options, where)
  const project = await new Installed(where).open(folder, options.profile)
  for (const note of project.notes) console.log(`- ${note}`)
  const places = {
    root: where.root,
    cacheFolder: where.cacheOf(id),
    outputFolder: options.profile ? join(where.outputOf(id), `as-${project.profile.id}`) : where.outputOf(id),
  }
  const studio = new Studio(folder, project, places)
  return command.run({ folder, project, places, studio, details, options, where })
}

/** What a finished project was, and what made it, can still be read. Nothing else is done with it. */
async function readFinished(name: string, folder: ProjectFolder, where: Workspace): Promise<void> {
  const { called } = folder
  if (name !== 'explain')
    throw new Error(
      `${called} is finished, so nothing is made from it: try wf verify ${called} or wf explain ${called}`,
    )
  console.log(await new FinishedProject(where.root, folder).explain())
}

/** Only the film's own look leaves the studio, and only made with this repository's code. */
async function mayExport(id: string, { profile }: CommandOptions, where: Workspace): Promise<void> {
  if (profile)
    throw new Error('--profile is for looking; to export in another look, choose that profile in the project')
  const elsewhere = await codeFromElsewhere(where.root)
  if (elsewhere.length > 0)
    throw new Error(`${id} would be made with code from elsewhere:\n  ${elsewhere.join('\n  ')}`)
}

async function verify(ids: readonly string[], where: Workspace): Promise<void> {
  if (ids.length === 0) throw new Error('no project here declares finished work')
  for (const id of ids) {
    const { folder, name } = where.shelfOf(id)
    const problems = await new FinishedProject(where.root, new ProjectFolder(name, folder, id)).problems()
    if (problems.length > 0) {
      const more = problems.length > PROBLEMS_SHOWN ? `\n  and ${problems.length - PROBLEMS_SHOWN} more` : ''
      throw new Error(`${id} is not as it was:\n  ${problems.slice(0, PROBLEMS_SHOWN).join('\n  ')}${more}`)
    }
    console.log(`${id}: exactly as it was`)
  }
}

function lengthOf({ shots, durationInFrames, fps }: Cut): string {
  return `${shots.length} shots, ${(durationInFrames / fps).toFixed(1)} s`
}

/** Studio says which of them the film does not have. */
function framesIn(text: string): number[] {
  return text.split(',').map((each) => (each.trim() === '' ? Number.NaN : Number(each)))
}

function countFrom(text: string): number {
  const count = Number(text)
  if (Number.isInteger(count) && count > 0) return count
  throw new Error(`"${text}" is not a number of frames`)
}
