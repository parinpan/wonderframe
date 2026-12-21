import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { checked, parseData, WfError } from '@wf/core'
import { z } from 'zod'
import type { Env } from './platform'
import { writeWhole } from './write'

/** The one module that reads credentials. Nothing here is ever printed. */
export const CredentialsSchema = z.strictObject({
  ownerSecret: z.string().regex(/^[0-9a-f]{64}$/, 'it is not 32 bytes in hex'),
  keys: z.record(z.string(), z.string().min(1)),
})
export type Credentials = z.infer<typeof CredentialsSchema>

export const credentialsFile = (configDir: string) => join(configDir, 'credentials.json')
export const sshKeyFile = (configDir: string) => join(configDir, 'ssh', 'id_ed25519')

export function refuseReadableByOthers(file: string): void {
  if (statSync(file).mode & 0o077) {
    throw new WfError('WF-E-INSECURE-FILE', `${file} can be read or changed by others`, {
      next: `Run chmod 600 on ${file}, then retry.`,
    })
  }
}

export function readCredentials(configDir: string): Credentials | undefined {
  const file = credentialsFile(configDir)
  if (!existsSync(file)) return undefined
  refuseReadableByOthers(file)
  const text = readFileSync(file, 'utf8')
  // A parse error must not quote the file's contents.
  try {
    return checked(file, parseData(file, text), CredentialsSchema)
  } catch {
    throw new WfError('WF-E-DATA', `${file} is not a valid credentials file`)
  }
}

export function newCredentials(): Credentials {
  return { ownerSecret: randomBytes(32).toString('hex'), keys: {} }
}

export function writeCredentials(configDir: string, credentials: Credentials): void {
  writeWhole(credentialsFile(configDir), `${JSON.stringify(credentials, null, 2)}\n`, 0o600)
}

/** A provider key: from the environment only on CI, otherwise from the file. */
export function providerKey(configDir: string, env: Env, service: string, variable: string): string | undefined {
  if (env.CI === 'true' && env[variable]) return env[variable]
  return readCredentials(configDir)?.keys[service]
}
