import { type ErrorCode, imageAllows, type Images, POD_ENV, type Purpose } from '@wf/core'

/** What the adapter refuses before any request is sent (plan §10.2). The pinned schema is checked separately. */
export interface CreateContext {
  images: Images
  /** Image repositories that need a pull credential. */
  privateRepositories: readonly string[]
  /** Credential ids the provider knows, with the expiry the owner stated. Never a credential. */
  credentials: Readonly<Record<string, { expiresAt: Date }>>
  dataCenterIds: readonly string[]
  minCuda: string
}

const ALLOWED = ['name', 'image', 'registry', 'gpu', 'cloud', 'dataCenterIds', 'disk', 'ports', 'env', 'stopAt', 'restarts']

type Body = Record<string, unknown> & {
  image?: string
  registry?: string
  gpu?: { id?: string; count?: number; minCudaVersion?: string }
  env?: Record<string, string>
  restarts?: Record<string, unknown>
  stopAt?: string
}

function shape(body: Body, context: CreateContext): string | undefined {
  const same = (value: unknown, wanted: unknown) => JSON.stringify(value) === JSON.stringify(wanted)
  const extra = Object.keys(body).filter((key) => !ALLOWED.includes(key))
  if (extra.length > 0) return `it has ${extra.join(', ')}`
  if (!body.stopAt) return 'it has no stopAt'
  if (!same(body.restarts, { policy: 'NEVER', terminateOnExit: true })) return 'restarts must be NEVER and terminate on exit'
  if (!same(body.ports, ['22/tcp'])) return 'the only port is 22/tcp'
  if (body.cloud !== 'SECURE') return 'the cloud must be SECURE'
  if (!body.gpu?.id || body.gpu.count !== 1 || body.gpu.minCudaVersion !== context.minCuda) return 'the GPU is not stated'
  const centres = body.dataCenterIds as string[] | undefined
  if (centres?.length !== 1 || !context.dataCenterIds.includes(centres[0] as string)) return 'name one allowed data centre'
  if (typeof body.disk !== 'number') return 'the disk size is not stated'
  if (!/^[^@]+@sha256:[0-9a-f]{64}$/.test(body.image ?? '')) return 'the image must be named by digest'
  if (!same(Object.keys(body.env ?? {}).sort(), [...POD_ENV])) return 'env must hold exactly the five WF keys'
  return undefined
}

function credential(body: Body, context: CreateContext): ErrorCode | undefined {
  const repository = (body.image ?? '').split('@')[0] as string
  const id = body.registry
  if (!context.privateRepositories.includes(repository)) return id === undefined ? undefined : 'WF-E-REGISTRY-UNEXPECTED'
  if (id === undefined) return 'WF-E-REGISTRY-MISSING'
  const known = Object.hasOwn(context.credentials, id) ? context.credentials[id] : undefined
  if (!known) return 'WF-E-REGISTRY-UNKNOWN'
  return known.expiresAt <= new Date(body.stopAt as string) ? 'WF-E-REGISTRY-EXPIRED' : undefined
}

export function checkCreate(body: Body, context: CreateContext): { refused: ErrorCode; why: string } | 'send' {
  const wrong = shape(body, context)
  if (wrong) return { refused: 'WF-E-REQUEST', why: wrong }
  const registry = credential(body, context)
  if (registry) return { refused: registry, why: 'the image pull credential' }
  const purpose = body.env?.WF_SCOPE?.split('/')[1] as Purpose
  const image = body.image as string
  if (imageAllows(context.images, image, purpose)) return 'send'
  const rejected = context.images[image] === 'rejected'
  return { refused: rejected ? 'WF-E-IMAGE-REJECTED' : 'WF-E-IMAGE-NOT-QUALIFIED', why: 'the image state' }
}
