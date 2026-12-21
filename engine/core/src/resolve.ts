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
}

type Layer = { readonly rank: Rank; readonly file: string }
type CustomizeOf = Profile['customize']

export function resolve(loaded: Loaded, shot?: string): ResolvedTree {
  const { project, profile, workflow, files } = loaded
  const chosen = shot === undefined ? undefined : shotOf(project, shot)
  refuseLater(profile.compose, files.profile)
  refuseLater(project.compose, files.project)

  const bindings = bind(loaded)
  const boundOf = (kind: 'asset' | 'capability' | 'format') =>
    Object.entries(bindings)
      .filter(([role]) => workflow.roles[role]?.kind === kind)
      .map(([, { value }]) => value)

  const outputId = bindings[workflow.output]?.value
  const format = outputId === undefined ? undefined : loaded.formats.get(outputId)
  if (!format) {
    throw new WfError('WF-E-UNBOUND', `${workflow.id}: its output role ${workflow.output} is not bound to a format`)
  }

  const layers: { layer: Layer; configure: Project['configure']; customize: CustomizeOf }[] = [
    { layer: { rank: 3, file: files.profile }, configure: profile.configure, customize: profile.customize },
    { layer: { rank: 4, file: files.project }, configure: project.configure, customize: project.customize },
    ...(chosen
      ? [{ layer: { rank: 5 as Rank, file: files.project }, configure: chosen.configure ?? {}, customize: chosen.customize ?? {} }]
      : []),
  ]

  const settings: ResolvedTree['settings'] = {}
  for (const id of boundOf('capability')) {
    const capability = loaded.capabilities.get(id)
    if (!capability) throw new WfError('WF-E-UNKNOWN-ID', `there is no ${id}`)
    settings[id] = defaults(capability.settings, id, id)
  }
  for (const { layer, configure } of layers) {
    for (const [id, values] of Object.entries(configure)) {
      const capability = loaded.capabilities.get(id)
      if (!capability) throw new WfError('WF-E-UNKNOWN-ID', `${layer.file} configures ${id}, which does not exist`)
      for (const [name, value] of Object.entries(values)) {
        const sourced = accept(capability.settings, name, value, `${id}.${name}`, layer)
        const into = settings[id]
        if (into) into[name] = sourced
      }
    }
  }
  for (const [id, values] of Object.entries(settings)) {
    requireAll(loaded.capabilities.get(id)?.settings ?? {}, values, id)
  }

  const parameters: ResolvedTree['parameters'] = {}
  const inUse = boundOf('asset')
  for (const id of inUse) {
    const asset = loaded.assets.get(id)
    if (!asset) throw new WfError('WF-E-UNKNOWN-ID', `there is no ${id}`)
    parameters[id] = defaults(asset.parameters ?? {}, id, `${id}/asset.json`)
  }
  for (const [file, variants] of [
    [files.profile, profile.variant],
    [files.project, project.variant],
  ] as const) {
    for (const [id, name] of Object.entries(variants)) {
      const asset = assetOf(loaded, id, file)
      const variant = asset.variants?.[name]
      if (!variant) throw new WfError('WF-E-UNKNOWN-ID', `${file}: ${id} has no variant "${name}"`)
    }
  }
  // The highest-ranked selection wins.
  for (const [id, name] of Object.entries({ ...profile.variant, ...project.variant })) {
    const asset = assetOf(loaded, id, files.project)
    for (const [parameter, value] of Object.entries(asset.variants?.[name] ?? {})) {
      const layer: Layer = { rank: 2, file: `${id}#variant:${name}` }
      const sourced = accept(asset.parameters ?? {}, parameter, value, `${id}.values.${parameter}`, layer)
      const into = parameters[id]
      if (into) into[parameter] = sourced
    }
  }
  for (const { layer, customize } of layers) {
    for (const { asset: id, parameter, value, address } of addresses(customize, layer.file)) {
      const asset = assetOf(loaded, id, layer.file)
      const sourced = accept(asset.parameters ?? {}, parameter, value, address, layer)
      const into = parameters[id]
      if (into) into[parameter] = sourced
    }
  }
  for (const [id, values] of Object.entries(parameters)) {
    requireAll(loaded.assets.get(id)?.parameters ?? {}, values, id)
  }

  return { project: project.id, profile: project.profile, workflow: workflow.id, format, bindings, settings, parameters }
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

function bind({ profile, project, workflow, files, assets, capabilities, formats }: Loaded): ResolvedTree['bindings'] {
  const bindings: ResolvedTree['bindings'] = {}
  for (const [rank, file, register] of [
    [3, files.profile, profile.register],
    [4, files.project, project.register],
  ] as const) {
    for (const [role, value] of Object.entries(register)) {
      const declared = workflow.roles[role]
      if (!declared) throw new WfError('WF-E-UNDECLARED', `${file} binds ${role}, which ${workflow.id} does not have`)
      const known = { asset: assets, capability: capabilities, format: formats }[declared.kind]
      if (!known.has(value)) {
        throw new WfError('WF-E-UNKNOWN-ID', `${file} binds ${role} to ${value}, which is no ${declared.kind} here`)
      }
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

/** Flattens both ways of writing a value. Two that reach one value in one file are refused. */
function addresses(customize: CustomizeOf, file: string) {
  const found = new Map<string, { asset: string; parameter: string; value: Value; address: string }>()
  const add = (asset: string, parameter: string, value: Value) => {
    const address = `${asset}.values.${parameter}`
    if (found.has(address)) throw new WfError('WF-E-AMBIGUOUS', `${file} sets ${address} twice`)
    found.set(address, { asset, parameter, value, address })
  }
  for (const [key, told] of Object.entries(customize)) {
    if (key.includes('#')) throw new WfError('WF-E-UNSUPPORTED', `${file}: ${key} addresses a part, which arrives in M2`)
    const [, asset, parameter] = /^(asset:[^.]+)(?:\.values\.([^.]+))?$/.exec(key) ?? []
    if (asset && parameter && typeof told !== 'object') add(asset, parameter, told)
    else if (asset && !parameter && typeof told === 'object') {
      for (const [name, value] of Object.entries(told.values)) add(asset, name, value)
    } else throw new WfError('WF-E-DATA', `${file}: "${key}" is not an address with a value`)
  }
  return found.values()
}
