import { type ErrorCode, type Images, imageAllows, type Purpose, SCOPE_PATTERN } from '@wf/core'
import { z } from 'zod'

/** What the adapter refuses before any request is sent (plan §10.2). The pinned schema is checked in the tests. */
export interface CreateContext {
  images: Images
  /** Image repositories that need a pull credential. */
  privateRepositories: readonly string[]
  /** Credential ids the provider knows, with the expiry the owner stated. Never a credential. */
  credentials: Readonly<Record<string, { expiresAt: Date }>>
  dataCenterIds: readonly string[]
  gpuId: string
  diskGb: number
  minCuda: string
}

/** Every field that may be sent, with the only values it may have. Anything else is refused. */
function bodySchema({ gpuId, minCuda, diskGb, dataCenterIds }: CreateContext) {
  const stated = z.string().min(1)
  return z
    .strictObject({
      name: z.string().optional(),
      image: z.string().regex(/^[^@]+@sha256:[0-9a-f]{64}$/, 'it must be named by digest'),
      registry: stated.optional(),
      gpu: z.strictObject({ id: z.literal(gpuId), count: z.literal(1), minCudaVersion: z.literal(minCuda) }),
      cloud: z.literal('SECURE'),
      dataCenterIds: z.tuple([z.enum(dataCenterIds as [string, ...string[]])]),
      disk: z.literal(diskGb),
      ports: z.tuple([z.literal('22/tcp')]),
      env: z.strictObject({
        WF_REQ: z.string().regex(/^.+\.\d{1,12}$/),
        WF_TAG: stated,
        WF_KEYID: z.string().regex(/^[0-9a-f]{16}$/),
        WF_SCOPE: z.string().regex(SCOPE_PATTERN),
        WF_AUTHORIZED_KEY: stated,
      }),
      stopAt: z.iso.datetime(),
      restarts: z.strictObject({ policy: z.literal('NEVER'), terminateOnExit: z.literal(true) }),
    })
    .refine(({ env, stopAt }) => Date.parse(stopAt) === Number(env.WF_REQ.split('.').at(-1)) * 1000, {
      message: 'it is not the end that WF_REQ carries',
      path: ['stopAt'],
    })
}

type Body = z.infer<ReturnType<typeof bodySchema>>

function credential(body: Body, context: CreateContext): ErrorCode | undefined {
  const repository = body.image.split('@')[0] as string
  const id = body.registry
  if (!context.privateRepositories.includes(repository))
    return id === undefined ? undefined : 'WF-E-REGISTRY-UNEXPECTED'
  if (id === undefined) return 'WF-E-REGISTRY-MISSING'
  const known = Object.hasOwn(context.credentials, id) ? context.credentials[id] : undefined
  if (!known) return 'WF-E-REGISTRY-UNKNOWN'
  // An expiry that is not a date compares as false, so ask for proof that it lasts.
  return known.expiresAt > new Date(body.stopAt) ? undefined : 'WF-E-REGISTRY-EXPIRED'
}

export function checkCreate(candidate: unknown, context: CreateContext): { refused: ErrorCode; why: string } | 'send' {
  const parsed = bodySchema(context).safeParse(candidate)
  if (!parsed.success) {
    const why = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; ')
    return { refused: 'WF-E-REQUEST', why }
  }
  const body = parsed.data
  const registry = credential(body, context)
  if (registry) return { refused: registry, why: 'the image pull credential' }
  const purpose = body.env.WF_SCOPE.split('/')[1] as Purpose
  if (imageAllows(context.images, body.image, purpose)) return 'send'
  const rejected = context.images[body.image] === 'rejected'
  return { refused: rejected ? 'WF-E-IMAGE-REJECTED' : 'WF-E-IMAGE-NOT-QUALIFIED', why: 'the image state' }
}
