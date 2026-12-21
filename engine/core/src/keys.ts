import { canonicalJson, sha256 } from './data'
import type { ResolvedTree, Sourced } from './resolve'
import type { Asset, Decl } from './schemas'

/** Covers the manifest and the declared build files, never the folder they are in, so moving a resource changes no key. */
export function contentHash(manifest: Asset, buildFiles: Record<string, Uint8Array>): string {
  const files = Object.fromEntries(Object.entries(buildFiles).map(([name, data]) => [name, sha256(data)]))
  return sha256(canonicalJson({ manifest, files }))
}

export interface KeyInputs {
  readonly tree: ResolvedTree
  readonly decls: (owner: string) => Record<string, Decl>
  /** Content hashes of every asset and capability build input, by id. */
  readonly inputs: Record<string, string>
}

/** What a viewer approves in a still: everything that changes its look, without motion and quality settings. */
export function lookKey({ tree, decls, inputs }: KeyInputs): string {
  const looked = (values: Record<string, Record<string, Sourced>>) =>
    Object.fromEntries(
      Object.entries(values).map(([owner, byName]) => [
        owner,
        Object.fromEntries(
          Object.entries(byName).flatMap(([name, { value }]) => {
            const decl = decls(owner)[name]
            return decl?.affects === 'motion' || decl?.quality ? [] : [[name, value]]
          }),
        ),
      ]),
    )
  const bound = Object.fromEntries(Object.entries(tree.bindings).map(([role, { value }]) => [role, value]))
  return sha256(
    canonicalJson({
      bound,
      format: tree.format,
      settings: looked(tree.settings),
      parameters: looked(tree.parameters),
      inputs,
    }),
  )
}

export interface WorkUnit {
  readonly id: string
  readonly kind: string
  readonly command: string
  readonly args: readonly string[]
  readonly inputs: readonly string[]
  readonly outputs: { readonly dir: string; readonly expected: readonly string[] }
}

/** What will be run: each unit's command and arguments, the input hashes and every motion value. */
export function planHash({ tree, decls, inputs }: KeyInputs, units: readonly WorkUnit[]): string {
  const moving = [...Object.entries(tree.settings), ...Object.entries(tree.parameters)].flatMap(([owner, values]) =>
    Object.entries(values).flatMap(([name, { value }]) =>
      decls(owner)[name]?.affects === 'motion' ? [[`${owner}.${name}`, value]] : [],
    ),
  )
  return sha256(canonicalJson({ units, inputs, moving: Object.fromEntries(moving) }))
}
