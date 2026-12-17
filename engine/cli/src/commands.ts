import { join } from 'node:path'
import type { Profile, Project } from '@wonderframe/core'
import { Benchmark } from './benchmark'
import { ProjectFolder, spokenLines } from './project-folder'
import { RecordingSession } from './recording-session'
import { Studio } from './studio'
import { workspace } from './workspace'

export interface CommandOptions {
  readonly profile?: string | undefined
  readonly frames?: string | undefined
  readonly accept?: string | undefined
  readonly calibrate: boolean
  readonly refresh: boolean
  readonly record: boolean
}

interface CommandRequest {
  readonly folder: ProjectFolder
  readonly project: Project
  readonly studio: Studio
  /** Everything typed after the project's name. */
  readonly details: readonly string[]
  readonly options: CommandOptions
}

interface Command {
  readonly usage: string
  readonly summary: string
  run(request: CommandRequest): Promise<void>
}

const NARRATION_TIMEOUT_MS = 120_000

/** Everything `wf` can do with a project. To add a command, add it here; the usage text follows. */
const COMMANDS: Readonly<Record<string, Command>> = {
  resources: {
    usage: '[terms] | --refresh',
    summary: "find what the project's assets offer; describe them again",
    async run({ studio, details, options }) {
      if (options.refresh) await studio.refreshCatalogue()
      for (const { id, version, status, summary, anchors, drivers } of (await studio.catalogue()).search(details)) {
        console.log(`${id}@${version} [${status}]\n  ${summary}`)
        console.log(`  anchors: ${Object.keys(anchors).join(', ')}`)
        console.log(`  controls: ${Object.keys(drivers).join(', ') || 'none'}`)
      }
    },
  },
  survey: {
    usage: '[--calibrate]',
    summary: 'compile, then check every shot through the camera, without rendering',
    async run({ studio, options }) {
      const { cut, surveys } = await studio.survey({ isCalibrated: options.calibrate })
      const seconds = (cut.durationInFrames / cut.fps).toFixed(1)
      const slowest = Math.max(...surveys.map((survey) => survey.seconds))
      console.log(`${cut.shots.length} shots, ${seconds} s, all clear; slowest survey ${slowest} s`)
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
    async run({ folder, project, options }) {
      if (!project.narrator) throw new Error(`${project.id} has no narrator; choose one in its project.ts`)
      const lines = spokenLines(await folder.production(), await folder.words(project.language))
      const session = new RecordingSession(folder, project.narrator, lines)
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
      console.log(await studio.film('draft'))
    },
  },
  preview: {
    usage: '',
    summary: "open the draft in the compositor's interactive preview",
    run: ({ studio }) => studio.preview(),
  },
  final: {
    usage: '',
    summary: 'full-quality film',
    async run({ studio }) {
      console.log(await studio.film('final'))
    },
  },
  frames: {
    usage: '--frames=10,200',
    summary: 'full-quality stills',
    async run({ studio, options }) {
      if (!options.frames) throw new Error('say which: --frames=10,200')
      console.log((await studio.stills(options.frames.split(',').map(Number), 'final')).join('\n'))
    },
  },
  open: {
    usage: '<shot>',
    summary: "save a shot in the renderer's own format",
    async run({ studio, details: [shot = ''] }) {
      console.log(await studio.open(shot))
    },
  },
  bench: {
    usage: '[--accept="why"]',
    summary: 'time every phase; fail if slower than the accepted baseline',
    async run({ studio, folder, project, options }) {
      const benchmark = new Benchmark(join(folder.path, 'benchmarks'), project.profile.id)
      const measured = [...(await studio.measure('draft')), ...(await studio.measure('final'))]
      console.table(measured.map(({ shot, quality, cost }) => ({ shot, quality, ...cost })))
      await benchmark.record(measured)
      if (options.accept) return benchmark.accept(measured, options.accept)
      const problems = await benchmark.compare(measured)
      if (problems.length === 0) return
      throw new Error(`worse than the baseline:\n  ${problems.join('\n  ')}\nif that is right, --accept="why"`)
    },
  },
}

const USAGE_COLUMN = 42

export function usage(): string {
  const commands = Object.entries(COMMANDS).map(
    ([name, details]) => `${`wf ${name} <project> ${details.usage}`.padEnd(USAGE_COLUMN)} ${details.summary}`,
  )
  return [
    ...commands,
    '',
    'Add --profile=<name> to see a project in another look. It never replaces its own films.',
  ].join('\n')
}

export async function runCommand(
  [name = '', id, ...details]: readonly string[],
  options: CommandOptions,
): Promise<void> {
  const command = COMMANDS[name]
  if (!command) throw new Error(name ? `there is no command "${name}"\n${usage()}` : usage())
  if (!id) throw new Error(`name a project: wf ${name} <project> ${command.usage}`)
  const folder = new ProjectFolder(id)
  const chosen = await folder.project()
  const project = options.profile ? { ...chosen, profile: await profileNamed(options.profile) } : chosen
  const studio = new Studio(folder, project, {
    root: workspace.root,
    cacheFolder: workspace.cacheOf(id),
    outputFolder: options.profile ? join(workspace.outputOf(id), `as-${project.profile.id}`) : workspace.outputOf(id),
  })
  return command.run({ folder, project, studio, details, options })
}

async function profileNamed(name: string): Promise<Profile> {
  const module: { default: Profile } = await import(`@wonderframe/profile-${name}`)
  return module.default
}
