import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { checked, NameSchema, WfError, WorkflowIdSchema } from '@wf/core'
import type { Invocation } from '../context'
import { findDir } from '../workspace'
import { makeDir, writeNew } from '../write'

export default async function create({ args, options, context }: Invocation): Promise<void> {
  const [given] = args
  const { profile, workflow } = options
  if (!given || typeof profile !== 'string' || typeof workflow !== 'string') {
    throw new WfError('WF-E-USAGE', 'new needs a name, --profile and --workflow; neither has a default')
  }
  const { root, env, io } = context
  const name = checked('the project name', given, NameSchema)
  // An approval's subject `engine` means the whole engine.
  if (name === 'engine') throw new WfError('WF-E-USAGE', 'a project cannot be called engine')
  checked('the profile name', profile, NameSchema)
  const flow = checked('the workflow', workflow, WorkflowIdSchema).slice('workflow:'.length)
  if (!findDir(root, env, 'profiles', profile)) throw new WfError('WF-E-UNKNOWN-ID', `there is no profile "${profile}"`)
  if (!findDir(root, env, 'library/workflows', flow)) throw new WfError('WF-E-UNKNOWN-ID', `there is no ${workflow}`)
  const dir = join(root, 'projects', name)
  if (existsSync(dir)) throw new WfError('WF-E-EXISTS', `projects/${name} is already there`)
  makeDir(dir)
  const project = {
    id: name,
    workflow,
    profile,
    register: {},
    configure: {},
    compose: {},
    customize: {},
    variant: {},
    shots: [],
  }
  writeNew(join(dir, 'project.json'), `${JSON.stringify(project, null, 2)}\n`)
  for (const [file, title] of [
    ['research.md', 'Research and sources'],
    ['script.md', 'Script'],
    ['storyboard.md', 'Storyboard'],
  ] as const) {
    writeNew(join(dir, file), `# ${title}\n`)
  }
  io.out(`made projects/${name}. Next: add shots, then \`npm run wf -- check ${name}\`.`)
}
