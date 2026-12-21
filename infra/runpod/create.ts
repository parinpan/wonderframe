import { type ErrorCode, type Images, imageAllows, POD_ENV, type Purpose } from '@wf/core'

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

const ALLOWED = [
  'name',
  'image',
  'registry',
  'gpu',
  'cloud',
  'dataCenterIds',
  'disk',
  'ports',
  'env',
  'stopAt',
  'restarts',
]

type Body = Record<string, unknown> & {
  image?: string
  registry?: string
  gpu?: { id?: string; count?: number; minCudaVersion?: string }
  env?: Record<string, string>
  restarts?: Record<string, unknown>
  stopAt?: string
}

const same = (value: unknown, wanted: unknown) => JSON.stringify(value) === JSON.stringify(wanted)

/** Each rule of the body, with what is said when it is broken. The first broken one refuses. */
const RULES: readonly (readonly [string, (body: Body, context: CreateContext) => boolean])[] = [
  ['it has a field that is never sent', (body) => Object.keys(body).every((key) => ALLOWED.includes(key))],
  ['it has no stopAt', (body) => Boolean(body.stopAt)],
  ['restarts must be NEVER and terminate on exit', (b) => same(b.restarts, { policy: 'NEVER', terminateOnExit: true })],
  ['the only port is 22/tcp', (body) => same(body.ports, ['22/tcp'])],
  ['the cloud must be SECURE', (body) => body.cloud === 'SECURE'],
  ['the GPU is not stated', (body) => Boolean(body.gpu?.id) && body.gpu?.count === 1],
  ['the driver floor is not stated', (body, context) => body.gpu?.minCudaVersion === context.minCuda],
  [
    'name one allowed data centre',
    (body, context) => {
      const centres = body.dataCenterIds as string[] | undefined
      return centres?.length === 1 && context.dataCenterIds.includes(centres[0] as string)
    },
  ],
  ['the disk size is not stated', (body) => typeof body.disk === 'number'],
  ['the image must be named by digest', (body) => /^[^@]+@sha256:[0-9a-f]{64}$/.test(body.image ?? '')],
  ['env must hold exactly the five WF keys', (body) => same(Object.keys(body.env ?? {}).sort(), [...POD_ENV])],
]

function credential(body: Body, context: CreateContext): ErrorCode | undefined {
  const repository = (body.image ?? '').split('@')[0] as string
  const id = body.registry
  if (!context.privateRepositories.includes(repository))
    return id === undefined ? undefined : 'WF-E-REGISTRY-UNEXPECTED'
  if (id === undefined) return 'WF-E-REGISTRY-MISSING'
  const known = Object.hasOwn(context.credentials, id) ? context.credentials[id] : undefined
  if (!known) return 'WF-E-REGISTRY-UNKNOWN'
  return known.expiresAt <= new Date(body.stopAt as string) ? 'WF-E-REGISTRY-EXPIRED' : undefined
}

export function checkCreate(body: Body, context: CreateContext): { refused: ErrorCode; why: string } | 'send' {
  const broken = RULES.find(([, holds]) => !holds(body, context))
  if (broken) return { refused: 'WF-E-REQUEST', why: broken[0] }
  const registry = credential(body, context)
  if (registry) return { refused: registry, why: 'the image pull credential' }
  const purpose = body.env?.WF_SCOPE?.split('/')[1] as Purpose
  const image = body.image as string
  if (imageAllows(context.images, image, purpose)) return 'send'
  const rejected = context.images[image] === 'rejected'
  return { refused: rejected ? 'WF-E-IMAGE-REJECTED' : 'WF-E-IMAGE-NOT-QUALIFIED', why: 'the image state' }
}
