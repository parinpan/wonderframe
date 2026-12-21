import { randomUUID } from 'node:crypto'
import { chmodSync, existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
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
import { makeDir, writeNew, writeWhole } from '../write'

/** Names an export bundle, so that the secret scan knows one wherever it turns up. */
const MARK = ['wonderframe', 'export', 'bundle'].join('-')

const BundleSchema = z.strictObject({
  mark: z.string().refine((mark) => mark === MARK),
  version: z.literal(1),
  credentials: CredentialsSchema,
  sshPrivate: z.string().min(1),
  sshPublic: z.string().min(1),
})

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

  if (readCredentials(dirs.config)) context.io.out(`kept the owner secret in ${credentialsFile(dirs.config)}`)
  else {
    writeCredentials(dirs.config, newCredentials())
    context.io.out(`made an owner secret in ${credentialsFile(dirs.config)}`)
  }
  const machine = join(dirs.config, 'machine-id')
  if (!existsSync(machine)) writeNew(machine, `${randomUUID()}\n`, 0o600)
  const key = sshKeyFile(dirs.config)
  if (existsSync(key)) refuseReadableByOthers(key)
  else {
    runTool('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'wonderframe', '-f', key])
    context.io.out(`made the SSH key ${key}`)
  }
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

function importFrom(path: string, config: string): void {
  const file = resolve(path)
  if (existsSync(credentialsFile(config)) || existsSync(sshKeyFile(config))) {
    throw new WfError('WF-E-EXISTS', `${config} already has a secret or a key; an import never replaces one`)
  }
  let bundle: z.infer<typeof BundleSchema>
  try {
    bundle = checked(file, parseData(file, readFileSync(file, 'utf8')), BundleSchema)
  } catch {
    throw new WfError('WF-E-DATA', `${file} is not an export bundle`)
  }
  writeWhole(sshKeyFile(config), bundle.sshPrivate, 0o600)
  writeWhole(`${sshKeyFile(config)}.pub`, bundle.sshPublic, 0o644)
  writeCredentials(config, bundle.credentials)
}
