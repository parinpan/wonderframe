import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { FilmCut, type PlateQuality } from '@wonderframe/film/cut'
import { nightWorkshop } from '@wonderframe/profile-night-workshop'
import { AssetWorkshop } from './asset-workshop'
import { FilmLab } from './film-lab'
import { ElevenLabsProvider } from './narration/elevenlabs'
import { EstimateProvider } from './narration/estimate'
import { Narrator } from './narration/narrator'
import type { NarrationProvider } from './narration/provider'
import { PlateWorkshop } from './plate-workshop'
import { PRODUCTION_COMMANDS, productionUsage } from './production/commands'
import { ProductionStudio } from './production/production-studio'
import { EpisodeFolder, workspace } from './workspace'

const DEFAULT_BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'
const NARRATION_TIMEOUT_MS = 120_000

const USAGE = `${productionUsage()}

The first two videos, kept until the new engine has replaced them:
wf assets [id...] [--inspect-only]     build GLBs in Blender, check them, update the registry
wf narrate <episode> [--provider=estimate|elevenlabs]
wf check <episode>                      prove facts, cues, timing and assets
wf stills <episode> [--frames=10,200]   render review frames
wf render <episode>                     check, then render out/<episode>.mp4
wf film <episode> <film> [--draft]      render Blender plates, then finish the film in Remotion
wf library [search terms]               find reusable creative resources before making new ones
wf library --refresh                    rebuild the catalogue from packages/film/blender`

function loadSettings() {
  try {
    process.loadEnvFile(join(workspace.root, '.env'))
  } catch {
    // .env is optional: only ElevenLabs needs it, and says so itself.
  }
  const { BLENDER_PATH, ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID } = process.env
  return {
    blenderPath: BLENDER_PATH || DEFAULT_BLENDER,
    elevenLabs:
      ELEVENLABS_API_KEY && ELEVENLABS_VOICE_ID ? { apiKey: ELEVENLABS_API_KEY, voiceId: ELEVENLABS_VOICE_ID } : null,
  }
}

const settings = loadSettings()
const workshop = new AssetWorkshop(settings.blenderPath)
const lab = new FilmLab()
const plates = new PlateWorkshop(settings.blenderPath)

function narrationProvider(name: string): NarrationProvider {
  if (name === 'estimate') return new EstimateProvider()
  if (name !== 'elevenlabs') throw new Error(`unknown narration provider "${name}"`)
  if (!settings.elevenLabs) throw new Error('set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env first')
  return new ElevenLabsProvider(settings.elevenLabs)
}

async function assets(ids: readonly string[], inspectOnly: boolean): Promise<void> {
  const chosen = ids.length > 0 ? ids : await workshop.assetIds()
  const problems: string[] = []
  for (const id of chosen) {
    if (!inspectOnly) await workshop.build(id)
    const report = await workshop.inspect(id)
    console.log(report.summary)
    problems.push(...report.problems)
  }
  if (problems.length > 0) throw new Error(`assets do not match their manifests:\n  ${problems.join('\n  ')}`)
  await workshop.publishRegistry()
}

async function check(folder: EpisodeFolder): Promise<void> {
  // Loaded late: it reads the asset registry, which `wf assets` must be able to rebuild.
  const { EpisodeReview } = await import('./episode-review')
  const { problems, notes } = await new EpisodeReview(workshop).examine(folder)
  for (const note of notes) console.log(`- ${note}`)
  if (problems.length > 0) throw new Error(`${folder.id} is not ready:\n  ${problems.join('\n  ')}`)
  console.log(`${folder.id} passes every check`)
}

async function library(terms: readonly string[], refresh: boolean): Promise<void> {
  if (refresh) await plates.refreshLibrary()
  const found = (await plates.library()).search(terms)
  for (const { id, version, status, summary, source, options } of found) {
    const defaults = Object.entries(options)
      .map(([name, value]) => `${name}=${value}`)
      .join(', ')
    console.log(`${id}@${version} [${status}]\n  ${summary}\n  ${source}(${defaults})`)
  }
  console.log(`${found.length} resource(s)`)
}

async function film(folder: EpisodeFolder, filmId: string, quality: PlateQuality): Promise<void> {
  const track = await folder.narration()
  if (!track) throw new Error('no narration yet; run wf narrate')
  const definition = await folder.film(filmId)
  await plates.render(new FilmCut(definition, track), quality)
  console.log(await lab.film(definition, quality))
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      provider: { type: 'string', default: 'elevenlabs' },
      frames: { type: 'string' },
      draft: { type: 'boolean', default: false },
      refresh: { type: 'boolean', default: false },
      accept: { type: 'string' },
      calibrate: { type: 'boolean', default: false },
      'inspect-only': { type: 'boolean', default: false },
    },
  })
  const [command, ...targets] = positionals
  const productionCommand = PRODUCTION_COMMANDS[command ?? '']
  if (productionCommand) {
    const studio = new ProductionStudio(nightWorkshop, settings.blenderPath)
    return productionCommand.run({ studio, targets, options: values })
  }
  if (command === 'assets') return assets(targets, values['inspect-only'])
  if (command === 'library') return library(targets, values.refresh)

  return episodeCommand(command, targets, values)
}

interface EpisodeOptions {
  readonly provider: string
  readonly draft: boolean
  readonly frames?: string | undefined
}

/** Commands for episodes of the first engine, which made the two Moon videos. */
async function episodeCommand(
  command: string | undefined,
  [episodeId, filmId]: readonly string[],
  values: EpisodeOptions,
): Promise<void> {
  if (!(command && episodeId)) throw new Error(`usage:\n${USAGE}`)
  const folder = new EpisodeFolder(episodeId)
  switch (command) {
    case 'narrate': {
      const narrator = new Narrator(narrationProvider(values.provider))
      const { recorded, reused } = await narrator.record(folder, AbortSignal.timeout(NARRATION_TIMEOUT_MS))
      console.log(`recorded: ${recorded.join(', ') || 'none'}; reused: ${reused.join(', ') || 'none'}`)
      return
    }
    case 'check':
      return check(folder)
    case 'stills':
      console.log(await lab.stills(folder, values.frames?.split(',').map(Number)))
      return
    case 'render':
      await check(folder)
      console.log(await lab.video(folder))
      return
    case 'film':
      if (!filmId) throw new Error(`usage:\n${USAGE}`)
      return film(folder, filmId, values.draft ? 'draft' : 'final')
    default:
      throw new Error(`unknown command "${command}"\n${USAGE}`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
