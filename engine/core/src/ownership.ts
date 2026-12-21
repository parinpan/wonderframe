import { createHmac, timingSafeEqual } from 'node:crypto'
import { canonicalJson, sha256 } from './data'
import type { ImageState, PodView, Purpose } from './contracts'

/**
 * Whose a pod is, from the pod alone. Ownership is never taken from a name. The tag covers what was asked for, so a
 * changed image, credential, port, command, scope or lease end makes a pod unverifiable.
 */
export const POD_ENV = ['WF_AUTHORIZED_KEY', 'WF_KEYID', 'WF_REQ', 'WF_SCOPE', 'WF_TAG'] as const

export interface TaggedConfig {
  image: string
  registry: string | null
  args: string
  cmd: readonly string[]
  entrypoint: readonly string[]
  ports: readonly string[]
  envKeys: readonly string[]
  scope: string
}

const hmac = (secret: Uint8Array, text: string) => createHmac('sha256', secret).update(text).digest('hex')

export function podTag(secret: Uint8Array, request: string, config: TaggedConfig): string {
  return hmac(secret, `wf-pod-v1\n${request}\n${sha256(canonicalJson(config))}`)
}

export function keyId(secret: Uint8Array): string {
  return hmac(secret, 'wf-keyid-v1').slice(0, 16)
}

/** What `infra/worker/images.json` records, by image reference. */
export type Images = Readonly<Record<string, ImageState>>

export function imageAllows(images: Images, image: string, purpose: Purpose): boolean {
  const state = Object.hasOwn(images, image) ? images[image] : undefined
  return state === 'qualified' || (state === 'candidate' && purpose !== 'work')
}

export type Ownership =
  | { ownership: 'unknown' }
  | { ownership: 'unverifiable' }
  | {
      ownership: 'owned'
      request: string
      scope: string
      purpose: Purpose
      lease: 'original' | 'later-than-original' | 'none'
      /** The end that was asked for, from the signed request, never the provider's current one. */
      leaseEnd: Date
    }

export interface Owner {
  secret: Uint8Array
  publicKey: string
}

export function ownershipOf(pod: PodView, owner: Owner): Ownership {
  const { env, config } = pod
  if (env.WF_REQ === undefined && env.WF_TAG === undefined) return { ownership: 'unknown' }
  const list = (observed: PodView['config']['cmd']) => (observed.kind === 'value' ? observed.value : [])
  const cmd = list(config.cmd)
  const entrypoint = list(config.entrypoint)
  const tagged: TaggedConfig = {
    image: config.image,
    registry: config.registry,
    args: config.args,
    cmd,
    entrypoint,
    ports: config.ports,
    envKeys: Object.keys(env)
      .filter((key) => key !== 'WF_TAG')
      .sort(),
    scope: env.WF_SCOPE ?? '',
  }
  const expected = Buffer.from(podTag(owner.secret, env.WF_REQ ?? '', tagged))
  const found = Buffer.from(env.WF_TAG ?? '')
  const parts = /^(.+)\.(\d{1,12})$/.exec(env.WF_REQ ?? '')
  const scope = /^([^/]+)\/(work|qualify|experiment)$/.exec(env.WF_SCOPE ?? '')
  const override = config.args !== '' || cmd.length > 0 || entrypoint.length > 0
  const exactKeys = Object.keys(env).sort().join() === POD_ENV.join()
  if (!exactKeys || override || !parts || !scope || found.length !== expected.length || !timingSafeEqual(found, expected)) {
    return { ownership: 'unverifiable' }
  }
  if (env.WF_AUTHORIZED_KEY !== owner.publicKey) return { ownership: 'unknown' }
  const leaseEnd = new Date(Number(parts[2]) * 1000)
  const lease = pod.stopAt === null ? 'none' : pod.stopAt > leaseEnd ? 'later-than-original' : 'original'
  return {
    ownership: 'owned',
    request: parts[1] as string,
    scope: scope[1] as string,
    purpose: scope[2] as Purpose,
    lease,
    leaseEnd,
  }
}
