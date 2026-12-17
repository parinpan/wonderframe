import { join } from 'node:path'
import { nightWorkshop } from '@wonderframe/profile-night-workshop'
import { workspace } from '../workspace'
import { Benchmark } from './benchmark'
import { ProductionFolder } from './production-folder'
import { ProductionStudio } from './production-studio'

export const PRODUCTION_USAGE = `wf resources [terms] | --refresh        find what the library has; rebuild its catalogue and types
wf survey <production> [--calibrate]    compile, then check every shot through the camera, without rendering
wf board <production>                   storyboard from the same declaration
wf draft <production>                   low-sample film with captions and labels
wf final <production>                   full-quality film
wf frames <production> --frames=10,200  full-quality stills
wf open <production> <shot>             save a shot as a .blend
wf bench <production>                   time every phase; fail if slower than the baseline (--accept="why" sets it)`

interface Options {
  readonly frames: string | undefined
  readonly calibrate: boolean
  readonly accept: string | undefined
}

/** Runs a production command. False means the command is not one of these. */
export async function runProductionCommand(command: string | undefined, targets: readonly string[], options: Options, blenderPath: string): Promise<boolean> {
  const studio = new ProductionStudio(nightWorkshop, blenderPath)
  const [id, shotId] = targets
  const folder = () => {
    if (!id) throw new Error(`name a production:\n${PRODUCTION_USAGE}`)
    return new ProductionFolder(id)
  }
  switch (command) {
    case 'resources': {
      if (process.argv.includes('--refresh')) await studio.refreshLibrary()
      const found = (await studio.catalogue()).search(targets)
      for (const { id: name, version, status, summary, anchors, drivers } of found) {
        console.log(`${name}@${version} [${status}]\n  ${summary}\n  anchors: ${Object.keys(anchors).join(', ')}\n  controls: ${Object.keys(drivers).join(', ') || 'none'}`)
      }
      return true
    }
    case 'survey': {
      const { cut, surveys } = await studio.survey(folder(), { calibrate: options.calibrate })
      console.log(`${cut.shots.length} shots, ${(cut.durationInFrames / cut.fps).toFixed(1)} s, all clear; slowest survey ${Math.max(...surveys.map(({ seconds }) => seconds))} s`)
      return true
    }
    case 'board':
      console.log(await studio.storyboard(folder()))
      return true
    case 'draft':
    case 'final':
      console.log(await studio.film(folder(), command))
      return true
    case 'frames':
      if (!options.frames) throw new Error('say which: --frames=10,200')
      console.log((await studio.stills(folder(), options.frames.split(',').map(Number), 'final')).join('\n'))
      return true
    case 'open':
      console.log(await studio.open(folder(), shotId ?? ''))
      return true
    case 'bench': {
      const benchmark = new Benchmark(join(workspace.root, 'benchmarks'))
      const measured = [...(await studio.measure(folder(), 'draft')), ...(await studio.measure(folder(), 'final'))]
      console.table(measured)
      const problems = await benchmark.compare(folder().id, measured)
      if (options.accept) await benchmark.accept(folder().id, measured, options.accept)
      else if (problems.length > 0) throw new Error(`slower than the accepted baseline:\n  ${problems.join('\n  ')}\naccept it with --accept="why"`)
      return true
    }
    default:
      return false
  }
}
