import { canonicalJson } from './data'
import { WfError } from './errors'
import type { Asset, Decl, Format, Profile, Project, Shot, Value, Workflow } from './schemas'

/** Lowest to highest: 1 the manifest's own default, 2 the selected variant, 3 profile, 4 project, 5 shot. */
export type Rank = 1 | 2 | 3 | 4 | 5
export interface Sourced<T = Value> {
  readonly value: T
  readonly source: { readonly rank: Rank; readonly address: string; readonly file: string }
}

export interface CapabilityDecls {
  readonly provides: readonly string[]
  readonly id: string
  readonly settings: Record<string, Decl>
}

export interface Loaded {
  readonly project: Project
  readonly profile: Profile
  readonly workflow: Workflow
  readonly formats: ReadonlyMap<string, Format>
  readonly assets: ReadonlyMap<string, Asset>
  readonly capabilities: ReadonlyMap<string, CapabilityDecls>
  readonly files: { readonly project: string; readonly profile: string; readonly workflow: string }
}

export interface ResolvedTree {
  readonly project: string
  readonly profile: string
  readonly workflow: string
  readonly format: Format
  readonly bindings: Record<string, Sourced<string>>
  /** By capability id, then setting. */
  readonly settings: Record<string, Record<string, Sourced>>
  /** By asset id, then parameter. */
  readonly parameters: Record<string, Record<string, Sourced>>
  /** What the profile says about things this project does not bind. A project or shot may not say such things. */
  readonly unused: readonly string[]
}

type Layer = { readonly rank: Rank; readonly file: string }
type CustomizeOf = Profile['customize']

/** A value for something that is not bound: refused from a project or shot, reported from a profile. */
function drop(unused: Set<string>, id: string, { rank, file }: Layer): void {
  if (rank >= 4) throw new WfError('WF-E-UNDECLARED', `${file} sets ${id}, which no role binds`)
  unused.add(`${id} (${file})`)
}

interface Told {
  readonly layer: Layer
  readonly configure: Project['configure']
  readonly customize: CustomizeOf
}

/** The profile, the project and, for one shot, the shot: in the order in which they win. */
function toldBy({ project, profile, files }: Loaded, shot: Shot | undefined): Told[] {
  const told: Told[] = [
    { layer: { rank: 3, file: files.profile }, configure: profile.configure, customize: profile.customize },
    { layer: { rank: 4, file: files.project }, configure: project.configure, customize: project.customize },
  ]
  if (shot) {
    const layer: Layer = { rank: 5, file: files.project }
    told.push({ layer, configure: shot.configure ?? {}, customize: shot.customize ?? {} })
  }
  return told
}

function boundOf({ workflow }: Loaded, bindings: ResolvedTree['bindings'], kind: 'asset' | 'capability'): string[] {
  return Object.entries(bindings)
    .filter(([role]) => workflow.roles[role]?.kind === kind)
    .map(([, { value }]) => value)
}

function capabilityOf({ capabilities }: Loaded, id: string, told: string): CapabilityDecls {
  const capability = capabilities.get(id)
  if (!capability) throw new WfError('WF-E-UNKNOWN-ID', `${told} ${id}, which does not exist`)
  return capability
}

function configureOne(
  loaded: Loaded,
  settings: ResolvedTree['settings'],
  { layer, configure: configured }: Told,
  unused: Set<string>,
): void {
  for (const [id, values] of Object.entries(configured)) {
    const { settings: decls } = capabilityOf(loaded, id, `${layer.file} configures`)
    for (const [name, value] of Object.entries(values)) {
      const sourced = accept(decls, name, value, `${id}.${name}`, layer)
      const into = settings[id]
      if (into) into[name] = sourced
      else drop(unused, id, layer)
    }
  }
}

function configure(loaded: Loaded, bound: string[], told: Told[], unused: Set<string>): ResolvedTree['settings'] {
  const settings: ResolvedTree['settings'] = {}
  for (const id of bound) settings[id] = defaults(capabilityOf(loaded, id, 'a binding names').settings, id, id)
  for (const each of told) configureOne(loaded, settings, each, unused)
  for (const [id, values] of Object.entries(settings)) {
    requireAll(loaded.capabilities.get(id)?.settings ?? {}, values, id)
  }
  return settings
}

function checkVariants(loaded: Loaded): void {
  const { profile, project, files } = loaded
  for (const [file, variants] of [
    [files.profile, profile.variant],
    [files.project, project.variant],
  ] as const) {
    for (const [id, name] of Object.entries(variants)) {
      if (!Object.hasOwn(assetOf(loaded, id, file).variants ?? {}, name)) {
        throw new WfError('WF-E-UNKNOWN-ID', `${file}: ${id} has no variant "${name}"`)
      }
    }
  }
}

function applyVariant(asset: Asset, name: string, into: Record<string, Sourced>): void {
  for (const [parameter, value] of Object.entries(asset.variants?.[name] ?? {})) {
    const layer: Layer = { rank: 2, file: `${asset.id}#variant:${name}` }
    const address = `${asset.id}.values.${parameter}`
    into[parameter] = accept(asset.parameters ?? {}, parameter, value, address, layer)
  }
}

/** The highest-ranked selection of a variant wins. */
function applyVariants(loaded: Loaded, parameters: ResolvedTree['parameters'], unused: Set<string>): void {
  checkVariants(loaded)
  const { profile, project, files } = loaded
  for (const [id, name] of Object.entries({ ...profile.variant, ...project.variant })) {
    const into = parameters[id]
    if (into) applyVariant(assetOf(loaded, id, files.project), name, into)
    else if (Object.hasOwn(project.variant, id)) drop(unused, id, { rank: 4, file: files.project })
    else drop(unused, id, { rank: 3, file: files.profile })
  }
}

function customize(loaded: Loaded, bound: string[], told: Told[], unused: Set<string>): ResolvedTree['parameters'] {
  const parameters: ResolvedTree['parameters'] = {}
  for (const id of bound) {
    const asset = assetOf(loaded, id, 'a binding')
    parameters[id] = defaults(asset.parameters ?? {}, id, `${id}/asset.json`)
  }
  applyVariants(loaded, parameters, unused)
  for (const { layer, customize: customized } of told) {
    for (const { asset: id, parameter, value, address } of addresses(customized, layer.file)) {
      const sourced = accept(assetOf(loaded, id, layer.file).parameters ?? {}, parameter, value, address, layer)
      const into = parameters[id]
      if (into) into[parameter] = sourced
      else drop(unused, id, layer)
    }
  }
  for (const [id, values] of Object.entries(parameters)) {
    requireAll(loaded.assets.get(id)?.parameters ?? {}, values, id)
  }
  return parameters
}

function formatOf({ workflow, formats }: Loaded, bindings: ResolvedTree['bindings']): Format {
  const id = bindings[workflow.output]?.value
  const format = id === undefined ? undefined : formats.get(id)
  if (!format) {
    throw new WfError('WF-E-UNBOUND', `${workflow.id}: its output role ${workflow.output} is not bound to a format`)
  }
  return format
}

export function resolve(loaded: Loaded, shot?: string): ResolvedTree {
  const { project, profile, workflow, files } = loaded
  refuseLater(profile.compose, files.profile)
  refuseLater(project.compose, files.project)
  const told = toldBy(loaded, shot === undefined ? undefined : shotOf(project, shot))
  const bindings = bind(loaded)
  const unused = new Set<string>()
  const settings = configure(loaded, boundOf(loaded, bindings, 'capability'), told, unused)
  const parameters = customize(loaded, boundOf(loaded, bindings, 'asset'), told, unused)
  return {
    project: project.id,
    profile: project.profile,
    workflow: workflow.id,
    format: formatOf(loaded, bindings),
    bindings,
    settings,
    parameters,
    unused: [...unused].sort(),
  }
}

function shotOf(project: Project, id: string): Shot {
  const shot = project.shots.find((each) => each.id === id)
  if (!shot) throw new WfError('WF-E-UNKNOWN-ID', `${project.id} has no shot "${id}"`)
  return shot
}

function refuseLater(compose: Record<string, unknown>, file: string): void {
  if (Object.keys(compose).length > 0) {
    throw new WfError('WF-E-UNSUPPORTED', `${file} composes components, which arrives in M2`)
  }
}

function bindOne(loaded: Loaded, role: string, value: string, file: string): void {
  const { workflow, assets, capabilities, formats } = loaded
  const declared = workflow.roles[role]
  if (!declared) throw new WfError('WF-E-UNDECLARED', `${file} binds ${role}, which ${workflow.id} does not have`)
  const known = { asset: assets, capability: capabilities, format: formats }[declared.kind]
  if (!known.has(value)) {
    throw new WfError('WF-E-UNKNOWN-ID', `${file} binds ${role} to ${value}, which is no ${declared.kind} here`)
  }
  if (declared.provides && !capabilities.get(value)?.provides.includes(declared.provides)) {
    throw new WfError('WF-E-VALUE', `${file} binds ${role} to ${value}, which does not provide ${declared.provides}`)
  }
}

function bind(loaded: Loaded): ResolvedTree['bindings'] {
  const { profile, project, workflow, files } = loaded
  const bindings: ResolvedTree['bindings'] = {}
  for (const [rank, file, register] of [
    [3, files.profile, profile.register],
    [4, files.project, project.register],
  ] as const) {
    for (const [role, value] of Object.entries(register)) {
      bindOne(loaded, role, value, file)
      bindings[role] = { value, source: { rank, address: role, file } }
    }
  }
  const unbound = Object.entries(workflow.roles)
    .filter(([role, { required }]) => required && !bindings[role])
    .map(([role]) => role)
  if (unbound.length > 0) {
    throw new WfError('WF-E-UNBOUND', `${workflow.id} needs ${unbound.join(', ')}`, { missing: unbound })
  }
  return bindings
}

function defaults(decls: Record<string, Decl>, id: string, file: string): Record<string, Sourced> {
  return Object.fromEntries(
    Object.entries(decls).flatMap(([name, decl]) =>
      decl.default === undefined
        ? []
        : [[name, { value: decl.default, source: { rank: 1 as Rank, address: `${id}.${name}`, file } }]],
    ),
  )
}

function accept(decls: Record<string, Decl>, name: string, value: Value, address: string, layer: Layer): Sourced {
  const decl = Object.hasOwn(decls, name) ? decls[name] : undefined
  if (!decl) throw new WfError('WF-E-UNDECLARED', `${layer.file}: ${address} is not declared`)
  const type = decl.type === 'colour' ? 'string' : decl.type
  const wrong =
    typeof value !== type ||
    (decl.type === 'colour' && !/^#[0-9a-f]{6}$/.test(String(value))) ||
    (typeof value === 'number' && (value < (decl.min ?? value) || value > (decl.max ?? value)))
  if (wrong) throw new WfError('WF-E-VALUE', `${layer.file}: ${address} cannot be ${canonicalJson(value)}`)
  return { value, source: { rank: layer.rank, address, file: layer.file } }
}

function requireAll(decls: Record<string, Decl>, values: Record<string, Sourced>, owner: string): void {
  const missing = Object.keys(decls)
    .filter((name) => !Object.hasOwn(values, name))
    .map((name) => `${owner}.${name}`)
  if (missing.length > 0) throw new WfError('WF-E-UNSTATED', `nobody chose ${missing.join(', ')}`, { missing })
}

function assetOf({ assets }: Loaded, id: string, file: string): Asset {
  const asset = assets.get(id)
  if (!asset) throw new WfError('WF-E-UNKNOWN-ID', `${file} names ${id}, which does not exist`)
  return asset
}

interface Addressed {
  asset: string
  parameter: string
  value: Value
}

/** One key of `customize`: a dotted address with a value, or an asset with its `values`. */
function read(key: string, told: CustomizeOf[string], file: string): Addressed[] {
  if (key.includes('#')) throw new WfError('WF-E-UNSUPPORTED', `${file}: ${key} addresses a part, which arrives in M2`)
  const [, asset, parameter] = /^(asset:[^.]+)(?:\.values\.([^.]+))?$/.exec(key) ?? []
  if (asset && parameter && typeof told !== 'object') return [{ asset, parameter, value: told }]
  if (asset && !parameter && typeof told === 'object') {
    return Object.entries(told.values).map(([name, value]) => ({ asset, parameter: name, value }))
  }
  throw new WfError('WF-E-DATA', `${file}: "${key}" is not an address with a value`)
}

/** Flattens both ways of writing a value. Two that reach one value in one file are refused. */
function addresses(customize: CustomizeOf, file: string) {
  const found = new Map<string, Addressed & { address: string }>()
  for (const each of Object.entries(customize).flatMap(([key, told]) => read(key, told, file))) {
    const address = `${each.asset}.values.${each.parameter}`
    if (found.has(address)) throw new WfError('WF-E-AMBIGUOUS', `${file} sets ${address} twice`)
    found.set(address, { ...each, address })
  }
  return found.values()
}
