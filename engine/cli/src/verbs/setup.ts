import { randomUUID } from 'node:crypto'
import { chmodSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { checked, parseData, sha256, WfError } from '@wf/core'
import { z } from 'zod'
import type { Invocation } from '../context'
import {
  CredentialsSchema,
  credentialsFile,
  newCredentials,
  readCredentials,
  refuseReadableByOthers,
  sshKeyFile,
  writeCredentials,
} from '../credentials'
import { refuseInWorkTree, userDirs } from '../paths'
import { runTool } from '../spawn'
import { makeDir, placeDir, removeDraft, writeNew } from '../write'

/** Names an export bundle, so that the secret scan knows one wherever it turns up. */
const MARK = ['wonderframe', 'export', 'bundle'].join('-')

const BundleSchema = z.strictObject({
  mark: z.string().refine((mark) => mark === MARK),
  version: z.literal(1),
  credentials: CredentialsSchema,
  sshPrivate: z.string().min(1),
  sshPublic: z.string().min(1),
})

/** Makes a file unless a run at the same moment got there first. Says whether this one made it. */
function keepFirst(make: () => void): boolean {
  try {
    make()
    return true
  } catch (error) {
    if (!(error instanceof WfError && error.code === 'WF-E-EXISTS')) throw error
    return false
  }
}

/** Creates the secret once. Of several runs at the same moment, one makes it and the others keep it. */
function ownerSecret(config: string, io: Invocation['context']['io']): void {
  if (!readCredentials(config)) {
    // A key without credentials is half an identity: a new secret beside it would disown every pod.
    if (existsSync(sshKeyFile(config))) {
      throw new WfError('WF-E-EXISTS', `${config} has an SSH key and no credentials`, {
        next: 'Finish the import with the same bundle, or move the key away.',
      })
    }
    if (keepFirst(() => writeCredentials(config, newCredentials()))) {
      io.out(`made an owner secret in ${credentialsFile(config)}`)
      return
    }
  }
  io.out(`kept the owner secret in ${credentialsFile(config)}`)
}

/** Creates the key pair once, in a folder of its own that is then put in place whole. */
function sshKey(key: string, io: Invocation['context']['io']): void {
  if (existsSync(key)) {
    refuseReadableByOthers(key)
    return
  }
  const draft = `${dirname(key)}.${randomUUID()}.wf-partial`
  makeDir(draft, 0o700)
  try {
    runTool('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'wonderframe', '-f', join(draft, basename(key))])
    if (placeDir(draft, dirname(key))) {
      io.out(`made the SSH key ${key}`)
      return
    }
  } finally {
    removeDraft(draft)
  }
  // The folder was not empty. Either another run made the key, or something else is in the way.
  if (!existsSync(key)) {
    throw new WfError('WF-E-EXISTS', `${dirname(key)} holds ${readdirSync(dirname(key)).join(', ')} and no key`, {
      next: 'Move those files away, then run setup again.',
    })
  }
  refuseReadableByOthers(key)
}

/** Offline: no account, key, network or prompt. It creates what is missing and never replaces a secret. */
export default async function setup({ options, context }: Invocation): Promise<void> {
  const dirs = userDirs(context.env)
  if (options.export !== undefined)
    return exportTo(String(options.export), Boolean(options['with-keys']), dirs.config, context)
  for (const dir of [dirs.config, join(dirs.config, 'ssh'), dirs.state, dirs.cache]) {
    makeDir(dir, 0o700)
    // Only folders this program owns by name are tightened; nothing above them is touched.
    if (statSync(dir).mode & 0o077) chmodSync(dir, 0o700)
  }
  if (options.import !== undefined) importFrom(String(options.import), dirs.config)

  ownerSecret(dirs.config, context.io)
  const machine = join(dirs.config, 'machine-id')
  if (!existsSync(machine)) keepFirst(() => writeNew(machine, `${randomUUID()}\n`, 0o600))
  sshKey(sshKeyFile(dirs.config), context.io)
  context.io.out('set up. Remote work needs a provider key, which arrives in M1.')
}

async function exportTo(
  path: string,
  withKeys: boolean,
  config: string,
  context: Invocation['context'],
): Promise<void> {
  if (!context.io.isTTY) throw new WfError('WF-E-NO-TTY', 'an export needs a person at a terminal')
  const file = resolve(path)
  refuseInWorkTree(dirname(file), 'the export folder')
  const credentials = readCredentials(config)
  if (!credentials) throw new WfError('WF-E-NOT-SET-UP', 'there is nothing to export')
  const bundle = {
    mark: MARK,
    version: 1,
    credentials: withKeys ? credentials : { ...credentials, keys: {} },
    sshPrivate: readFileSync(sshKeyFile(config), 'utf8'),
    sshPublic: readFileSync(`${sshKeyFile(config)}.pub`, 'utf8'),
  }
  const text = `${JSON.stringify(bundle)}\n`
  writeNew(file, text, 0o600)
  context.io.out(`wrote ${file}. It holds secrets: move it safely and delete it. sha256 ${sha256(text)}`)
}

function bundleAt(file: string): z.infer<typeof BundleSchema> {
  try {
    return checked(file, parseData(file, readFileSync(file, 'utf8')), BundleSchema)
  } catch {
    // The message must not quote the file, which holds secrets.
    throw new WfError('WF-E-DATA', `${file} is not an export bundle`)
  }
}

/** Never replaces anything. What is already there must be the bundle's own, so a stopped import can be run again. */
function importFrom(path: string, config: string): void {
  const bundle = bundleAt(resolve(path))
  const parts = [
    [sshKeyFile(config), bundle.sshPrivate, 0o600],
    [`${sshKeyFile(config)}.pub`, bundle.sshPublic, 0o644],
    // Last: until it is there, `setup` sees an unfinished import and makes nothing.
    [credentialsFile(config), `${JSON.stringify(bundle.credentials, null, 2)}\n`, 0o600],
  ] as const
  const other = parts.find(([file, text]) => existsSync(file) && readFileSync(file, 'utf8') !== text)
  if (other) throw new WfError('WF-E-EXISTS', `${other[0]} holds something else; an import never replaces it`)
  for (const [file, text, mode] of parts) if (!existsSync(file)) writeNew(file, text, mode)
}
