import { type CreateOutcome, type Observed, type PodState, type PodView, WfError } from '@wf/core'

/** Runpod REST v2 bodies, after validation against the pinned schema, into the engine's words. */
// biome-ignore lint/suspicious/noExplicitAny: the shape is guaranteed by the schema, which the tests validate.
type Body = any

const STATES: Record<string, PodState> = {
  PROVISIONING: 'starting',
  STARTING: 'starting',
  RUNNING: 'running',
  EXITED: 'stopped',
  ERROR: 'error',
  TERMINATED: 'gone',
}

/** An explicit null and a missing key stay different things. */
export function observed<T>(owner: Body, key: string): Observed<T> {
  if (!owner || !Object.hasOwn(owner, key)) return { kind: 'absent' }
  return owner[key] === null ? { kind: 'null' } : { kind: 'value', value: owner[key] as T }
}

function computeKind(gpu: Body, cpu: Body): PodView['placement']['computeKind'] {
  if (gpu && cpu) return 'both'
  if (gpu) return 'gpu'
  return cpu ? 'cpu' : 'neither'
}

function mapPlacement(pod: Body): PodView['placement'] {
  const { gpu, cpu } = pod
  const gpuCount = observed<number>(gpu, 'count')
  return {
    computeKind: computeKind(gpu, cpu),
    gpuId: observed<string>(gpu, 'id'),
    // The schema's default for an omitted count is 1.
    gpuCount: gpu && gpuCount.kind === 'absent' ? { kind: 'value', value: 1 } : gpuCount,
    dataCenterId: observed<string>(pod, 'dataCenterId'),
    cudaVersion: observed<string>(pod, 'cudaVersion'),
    cloud: observed<'SECURE' | 'COMMUNITY'>(pod, 'cloud'),
  }
}

/** The address comes from GET only; a listing never carries it. */
function mapSsh(pod: Body, from: 'listing' | 'get'): PodView['ssh'] {
  if (from === 'listing') return 'not-in-listing'
  return pod.ssh?.direct ? { ...pod.ssh.direct } : null
}

const when = (time: string | null) => (time ? new Date(time) : null)

export function mapPod(pod: Body, from: 'listing' | 'get' = 'get'): PodView {
  const state = STATES[pod.status]
  if (!state) throw new WfError('WF-E-PROVIDER-CONTRACT', `unknown pod status "${pod.status}"`)
  return {
    id: pod.id,
    state,
    providerStatus: pod.status,
    env: pod.env,
    createdAt: new Date(pod.createdAt),
    startedAt: when(pod.startedAt),
    stopAt: when(pod.stopAt),
    locked: pod.locked,
    usdPerHour: observed<number>(pod, 'cost'),
    placement: mapPlacement(pod),
    config: {
      image: pod.image,
      args: pod.args ?? '',
      cmd: observed<string[]>(pod, 'cmd'),
      entrypoint: observed<string[]>(pod, 'entrypoint'),
      ports: pod.ports,
      registry: pod.registry ?? null,
    },
    faultEvidence: { restartCount: pod.restarts.count, lastExitCode: pod.restarts.lastExitCode },
    ssh: mapSsh(pod, from),
  }
}

export const hasMarkers = (pod: PodView) => 'WF_REQ' in pod.env || 'WF_TAG' in pod.env

/** A definite refusal is a 400 or 422 whose problem body says the same status. Everything else may have made a pod. */
export function mapCreate(status: number, body: Body, valid: boolean): CreateOutcome {
  if (status === 201 && valid) return { kind: 'created', pod: mapPod(body) }
  if ((status === 400 || status === 422) && valid && body?.status === status) return { kind: 'refused', status }
  return {
    kind: 'unresolved',
    reason: valid ? `status ${status}` : `status ${status} with a body outside the contract`,
  }
}

/** `more` asks for the next page. Anything odd is incomplete, and an incomplete listing proves no pod is absent. */
export function listingState(body: Body): 'complete' | 'more' | 'incomplete' {
  const { hasNextPage, nextCursor } = body.pagination
  const ids = body.pods.map((pod: Body) => pod.id)
  if (ids.length !== new Set(ids).size) return 'incomplete'
  if (hasNextPage === false && nextCursor === null) return 'complete'
  if (hasNextPage !== true || typeof nextCursor !== 'string' || !nextCursor) return 'incomplete'
  return 'more'
}

const BY_STATUS = {
  delete: { 204: 'accepted', 404: 'absent' },
  credential: { 200: 'known', 404: 'unknown' },
} as const

export function mapDelete(status: number): 'accepted' | 'absent' | 'error' {
  return (BY_STATUS.delete as Record<number, 'accepted' | 'absent'>)[status] ?? 'error'
}

export function mapCredential(status: number): 'known' | 'unknown' | 'unreadable' {
  return (BY_STATUS.credential as Record<number, 'known' | 'unknown'>)[status] ?? 'unreadable'
}

export const mapBalance = (body: Body) => ({ usd: body.balanceAmount, prepaid: body.billingMode === 'PREPAID' })

/** No record yet is "pending", never zero. */
export function mapBilled(body: Body): { usd: number; ms: number } | 'pending' {
  const records: Body[] = body.records
  if (records.length === 0) return 'pending'
  const sum = (field: string) => records.reduce((total, record) => total + record[field], 0)
  return { usd: Math.round(sum('totalAmount') * 1e6) / 1e6, ms: sum('timeBilledMs') }
}
