import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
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
  ProfileSchema,
  ProjectSchema,
  parseData,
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

function assetAt(file: string, id: string): Asset {
  const asset = read(file, AssetSchema)
  if (asset.id !== id) throw new WfError('WF-E-DATA', `${file} is in the folder of ${id} but calls itself ${asset.id}`)
  checkDecls(id, asset.parameters ?? {})
  return asset
}

function assetsIn(dir: string, into: Map<string, Asset>, files: Map<string, string>): void {
  const found = folders(dir).flatMap((category) => folders(join(dir, category)).map((name) => [category, name]))
  for (const [category, name] of found as [string, string][]) {
    const file = join(dir, category, name, 'asset.json')
    if (!existsSync(file)) continue
    const id = `asset:${category}/${name}`
    if (files.has(id)) throw new WfError('WF-E-AMBIGUOUS', `${id} is defined in ${files.get(id)} and in ${file}`)
    into.set(id, assetAt(file, id))
    files.set(id, file)
  }
}

export interface Workspace {
  readonly loaded: Loaded
  readonly capabilities: ReadonlyMap<string, Capability>
  /** Content hashes of every asset, for keys. */
  readonly inputs: Record<string, string>
}

interface Library {
  readonly assets: Map<string, Asset>
  readonly files: Map<string, string>
  readonly formats: Map<string, Format>
  readonly capabilities: Map<string, Capability>
  readonly workflows: Map<string, { workflow: Workflow; file: string }>
}

function formatsIn(dir: string, into: Library['formats']): void {
  if (!existsSync(dir)) return
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.json')) continue
    const format = read(join(dir, file), FormatSchema)
    if (format.id !== `format:${file.slice(0, -5)}`) throw new WfError('WF-E-DATA', `${file} calls itself ${format.id}`)
    into.set(format.id, format)
  }
}

function workflowsIn(dir: string, into: Library['workflows']): void {
  for (const name of folders(dir)) {
    const file = join(dir, name, 'workflow.json')
    const workflow = read(file, WorkflowSchema)
    if (workflow.id !== `workflow:${name}`) throw new WfError('WF-E-DATA', `${file} calls itself ${workflow.id}`)
    into.set(workflow.id, { workflow, file })
  }
}

async function capabilitiesIn(dir: string, into: Library['capabilities']): Promise<void> {
  for (const name of folders(dir)) {
    const file = join(dir, name, 'index.ts')
    const capability: Capability = (await import(pathToFileURL(file).href)).default
    if (capability.id !== `capability:${name}`) throw new WfError('WF-E-DATA', `${file} calls itself ${capability.id}`)
    checkDecls(capability.id, capability.settings ?? {})
    into.set(capability.id, capability)
  }
}

async function libraryFor(root: string, env: Env, projectDir: string): Promise<Library> {
  const library: Library = {
    assets: new Map(),
    files: new Map(),
    formats: new Map(),
    capabilities: new Map(),
    workflows: new Map(),
  }
  for (const base of roots(root, env)) {
    const dir = join(base, 'library')
    assetsIn(join(dir, 'assets'), library.assets, library.files)
    formatsIn(join(dir, 'formats'), library.formats)
    workflowsIn(join(dir, 'workflows'), library.workflows)
    await capabilitiesIn(join(dir, 'capabilities'), library.capabilities)
  }
  // A local resource is visible to its own project only, and may not stand in for a library one.
  assetsIn(join(projectDir, 'local'), library.assets, library.files)
  return library
}

function hashesOf({ assets, files }: Library): Record<string, string> {
  return Object.fromEntries(
    [...assets].map(([id, asset]) => {
      const dir = dirname(files.get(id) as string)
      const build = Object.fromEntries((asset.build?.files ?? []).map((f) => [f, readFileSync(join(dir, f))]))
      return [id, contentHash(asset, build)]
    }),
  )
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

  const library = await libraryFor(root, env, projectDir)
  const found = library.workflows.get(project.workflow)
  if (!found) throw new WfError('WF-E-UNKNOWN-ID', `${projectFile}: there is no ${project.workflow}`)
  const declared = [...library.capabilities].map(
    ([key, capability]) => [key, { id: key, settings: capability.settings ?? {} }] as const,
  )
  return {
    loaded: {
      project,
      profile,
      workflow: found.workflow,
      formats: library.formats,
      assets: library.assets,
      capabilities: new Map(declared),
      files: { project: projectFile, profile: profileFile, workflow: found.file },
    },
    capabilities: library.capabilities,
    inputs: hashesOf(library),
  }
}

export function projectNames(root: string, env: Env): string[] {
  return roots(root, env).flatMap((each) => folders(join(each, 'projects')))
}
