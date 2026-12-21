import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  type Asset,
  AssetSchema,
  type Capability,
  checkDecls,
  checked,
  contentHash,
  type Format,
  FormatSchema,
  type Loaded,
  NameSchema,
  parseData,
  ProfileSchema,
  ProjectSchema,
  WfError,
  type Workflow,
  WorkflowSchema,
} from '@wf/core'
import type { Env } from './platform'

/** Where resources are looked for. Fixtures are seen only when `WF_FIXTURES=1`. */
export function roots(root: string, env: Env): string[] {
  return env.WF_FIXTURES === '1' ? [root, join(root, 'test/fixtures')] : [root]
}

const folders = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : []

const read = <S extends Parameters<typeof checked>[2]>(file: string, schema: S) =>
  checked(file, parseData(file, readFileSync(file, 'utf8')), schema)

export function findDir(root: string, env: Env, ...parts: string[]): string | undefined {
  return roots(root, env)
    .map((each) => join(each, ...parts))
    .find((dir) => existsSync(dir))
}

function assetsIn(dir: string, into: Map<string, Asset>, files: Map<string, string>): void {
  for (const category of folders(dir)) {
    for (const name of folders(join(dir, category))) {
      const file = join(dir, category, name, 'asset.json')
      if (!existsSync(file)) continue
      const asset = read(file, AssetSchema)
      const id = `asset:${category}/${name}`
      if (asset.id !== id) throw new WfError('WF-E-DATA', `${file} is in the folder of ${id} but calls itself ${asset.id}`)
      if (files.has(id)) throw new WfError('WF-E-AMBIGUOUS', `${id} is defined in ${files.get(id)} and in ${file}`)
      checkDecls(id, asset.parameters ?? {})
      into.set(id, asset)
      files.set(id, file)
    }
  }
}

export interface Workspace {
  readonly loaded: Loaded
  readonly capabilities: ReadonlyMap<string, Capability>
  /** Content hashes of every asset, for keys. */
  readonly inputs: Record<string, string>
}

export async function loadProject(root: string, env: Env, id: string): Promise<Workspace> {
  const name = checked('the project name', id, NameSchema)
  const projectDir = findDir(root, env, 'projects', name)
  if (!projectDir) throw new WfError('WF-E-UNKNOWN-ID', `there is no project "${name}"`)
  const projectFile = join(projectDir, 'project.json')
  const project = read(projectFile, ProjectSchema)
  if (project.id !== name) throw new WfError('WF-E-DATA', `${projectFile} calls itself "${project.id}"`)

  const profileDir = findDir(root, env, 'profiles', project.profile)
  if (!profileDir) throw new WfError('WF-E-UNKNOWN-ID', `${projectFile}: there is no profile "${project.profile}"`)
  const profileFile = join(profileDir, 'profile.json')
  const profile = read(profileFile, ProfileSchema)

  const assets = new Map<string, Asset>()
  const files = new Map<string, string>()
  const formats = new Map<string, Format>()
  const capabilities = new Map<string, Capability>()
  const workflows = new Map<string, { workflow: Workflow; file: string }>()
  for (const base of roots(root, env)) {
    const library = join(base, 'library')
    assetsIn(join(library, 'assets'), assets, files)
    for (const file of existsSync(join(library, 'formats')) ? readdirSync(join(library, 'formats')).sort() : []) {
      if (!file.endsWith('.json')) continue
      const format = read(join(library, 'formats', file), FormatSchema)
      if (format.id !== `format:${file.slice(0, -5)}`) throw new WfError('WF-E-DATA', `${file} calls itself ${format.id}`)
      formats.set(format.id, format)
    }
    for (const each of folders(join(library, 'workflows'))) {
      const file = join(library, 'workflows', each, 'workflow.json')
      const workflow = read(file, WorkflowSchema)
      if (workflow.id !== `workflow:${each}`) throw new WfError('WF-E-DATA', `${file} calls itself ${workflow.id}`)
      workflows.set(workflow.id, { workflow, file })
    }
    for (const each of folders(join(library, 'capabilities'))) {
      const file = join(library, 'capabilities', each, 'index.ts')
      const capability: Capability = (await import(pathToFileURL(file).href)).default
      if (capability.id !== `capability:${each}`) throw new WfError('WF-E-DATA', `${file} calls itself ${capability.id}`)
      checkDecls(capability.id, capability.settings ?? {})
      capabilities.set(capability.id, capability)
    }
  }
  // A local resource is visible to its own project only, and may not stand in for a library one.
  assetsIn(join(projectDir, 'local'), assets, files)

  const found = workflows.get(project.workflow)
  if (!found) throw new WfError('WF-E-UNKNOWN-ID', `${projectFile}: there is no ${project.workflow}`)

  const inputs = Object.fromEntries(
    [...assets].map(([assetId, asset]) => {
      const dir = join(files.get(assetId) as string, '..')
      const build = Object.fromEntries((asset.build?.files ?? []).map((f) => [f, readFileSync(join(dir, f))]))
      return [assetId, contentHash(asset, build)]
    }),
  )

  return {
    loaded: {
      project,
      profile,
      workflow: found.workflow,
      formats,
      assets,
      capabilities: new Map(
        [...capabilities].map(([key, capability]) => [key, { id: key, settings: capability.settings ?? {} }]),
      ),
      files: { project: projectFile, profile: profileFile, workflow: found.file },
    },
    capabilities,
    inputs,
  }
}

export function projectNames(root: string, env: Env): string[] {
  return roots(root, env).flatMap((each) => folders(join(each, 'projects')))
}
