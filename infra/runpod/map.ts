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

export function mapPod(pod: Body, from: 'listing' | 'get' = 'get'): PodView {
  const state = STATES[pod.status]
  if (!state) throw new WfError('WF-E-PROVIDER-CONTRACT', `unknown pod status "${pod.status}"`)
  const { gpu, cpu } = pod
  const gpuCount = observed<number>(gpu, 'count')
  return {
    id: pod.id,
    state,
    providerStatus: pod.status,
    env: pod.env,
    createdAt: new Date(pod.createdAt),
    startedAt: pod.startedAt ? new Date(pod.startedAt) : null,
    stopAt: pod.stopAt ? new Date(pod.stopAt) : null,
    locked: pod.locked,
    usdPerHour: observed<number>(pod, 'cost'),
    placement: {
      computeKind: gpu && cpu ? 'both' : gpu ? 'gpu' : cpu ? 'cpu' : 'neither',
      gpuId: observed<string>(gpu, 'id'),
      // The schema's default for an omitted count is 1.
      gpuCount: gpu && gpuCount.kind === 'absent' ? { kind: 'value', value: 1 } : gpuCount,
      dataCenterId: observed<string>(pod, 'dataCenterId'),
      cudaVersion: observed<string>(pod, 'cudaVersion'),
      cloud: observed<'SECURE' | 'COMMUNITY'>(pod, 'cloud'),
    },
    config: {
      image: pod.image,
      args: pod.args ?? '',
      cmd: observed<string[]>(pod, 'cmd'),
      entrypoint: observed<string[]>(pod, 'entrypoint'),
      ports: pod.ports,
      registry: pod.registry ?? null,
    },
    faultEvidence: { restartCount: pod.restarts.count, lastExitCode: pod.restarts.lastExitCode },
    ssh: from === 'listing' ? 'not-in-listing' : pod.ssh?.direct ? { ...pod.ssh.direct } : null,
  }
}

export const hasMarkers = (pod: PodView) => 'WF_REQ' in pod.env || 'WF_TAG' in pod.env

/** A definite refusal is a 400 or 422 whose problem body says the same status. Everything else may have made a pod. */
export function mapCreate(status: number, body: Body, valid: boolean): CreateOutcome {
  if (status === 201 && valid) return { kind: 'created', pod: mapPod(body) }
  if ((status === 400 || status === 422) && valid && body?.status === status) return { kind: 'refused', status }
  return { kind: 'unresolved', reason: valid ? `status ${status}` : `status ${status} with a body outside the contract` }
}

/** `more` asks for the next page. Anything odd is incomplete, and an incomplete listing proves no pod is absent. */
export function listingState(body: Body): 'complete' | 'more' | 'incomplete' {
  const { hasNextPage, nextCursor } = body.pagination
  const ids = body.pods.map((pod: Body) => pod.id)
  if (ids.length !== new Set(ids).size) return 'incomplete'
  if (hasNextPage === false && nextCursor === null) return 'complete'
  return hasNextPage === true && typeof nextCursor === 'string' && nextCursor ? 'more' : 'incomplete'
}

export const mapDelete = (status: number) => (status === 204 ? 'accepted' : status === 404 ? 'absent' : 'error')

export const mapCredential = (status: number) => (status === 200 ? 'known' : status === 404 ? 'unknown' : 'unreadable')

export const mapBalance = (body: Body) => ({ usd: body.balanceAmount, prepaid: body.billingMode === 'PREPAID' })

/** No record yet is "pending", never zero. */
export function mapBilled(body: Body): { usd: number; ms: number } | 'pending' {
  const records: Body[] = body.records
  if (records.length === 0) return 'pending'
  const sum = (field: string) => records.reduce((total, record) => total + record[field], 0)
  return { usd: Math.round(sum('totalAmount') * 1e6) / 1e6, ms: sum('timeBilledMs') }
}
