import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ImageState, PodView, Purpose } from './contracts'
import { canonicalJson, sha256 } from './data'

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

/** A budget scope's name: it goes before a slash in `WF_SCOPE`, so it holds none. */
export const SCOPE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
export const SCOPE_PATTERN = /^([A-Za-z0-9][A-Za-z0-9._-]*)\/(work|qualify|experiment)$/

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
  return state === 'qualified' || (state === 'candidate' && (purpose === 'qualify' || purpose === 'experiment'))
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

const listed = (observed: PodView['config']['cmd']) => (observed.kind === 'value' ? observed.value : [])

/** What was asked for, read back from the pod. */
function askedFor({ env, config }: PodView): TaggedConfig {
  return {
    image: config.image,
    registry: config.registry,
    args: config.args,
    cmd: listed(config.cmd),
    entrypoint: listed(config.entrypoint),
    ports: config.ports,
    envKeys: Object.keys(env)
      .filter((key) => key !== 'WF_TAG')
      .sort(),
    scope: env.WF_SCOPE ?? '',
  }
}

function signed(pod: PodView, owner: Owner): boolean {
  const config = askedFor(pod)
  const overridden = config.args !== '' || config.cmd.length > 0 || config.entrypoint.length > 0
  if (overridden || Object.keys(pod.env).sort().join() !== POD_ENV.join()) return false
  const expected = Buffer.from(podTag(owner.secret, pod.env.WF_REQ ?? '', config))
  const found = Buffer.from(pod.env.WF_TAG ?? '')
  return found.length === expected.length && timingSafeEqual(found, expected)
}

function leaseOf(stopAt: Date | null, leaseEnd: Date): 'original' | 'later-than-original' | 'none' {
  if (stopAt === null) return 'none'
  return stopAt > leaseEnd ? 'later-than-original' : 'original'
}

export function ownershipOf(pod: PodView, owner: Owner): Ownership {
  const { env } = pod
  if (env.WF_REQ === undefined && env.WF_TAG === undefined) return { ownership: 'unknown' }
  const parts = /^(.+)\.(\d{1,12})$/.exec(env.WF_REQ ?? '')
  const scope = SCOPE_PATTERN.exec(env.WF_SCOPE ?? '')
  if (!parts || !scope || !signed(pod, owner)) return { ownership: 'unverifiable' }
  if (env.WF_AUTHORIZED_KEY !== owner.publicKey) return { ownership: 'unknown' }
  const leaseEnd = new Date(Number(parts[2]) * 1000)
  return {
    ownership: 'owned',
    request: parts[1] as string,
    scope: scope[1] as string,
    purpose: scope[2] as Purpose,
    lease: leaseOf(pod.stopAt, leaseEnd),
    leaseEnd,
  }
}
