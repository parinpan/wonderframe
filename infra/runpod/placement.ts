import type { Observed, PlacementState, PodView } from '@wf/core'

export interface PlacementConfig {
  gpuId: string
  gpuCount: number
  cloud: 'SECURE'
  minCuda: string
  dataCenterIds: readonly string[]
  /** The catalogue GPU price plus the declared disk rates. */
  ceilingUsdPerHour: number
  deadlineMinutes: number
}

export type Verdict = 'match' | 'mismatch' | 'unknown' | 'contradictory'

const version = (text: string) => {
  const parts = /^(\d+)\.(\d+)$/.exec(text)
  return parts ? [Number(parts[1]), Number(parts[2])] : undefined
}
const atLeast = ([a, b]: number[], [c, d]: number[]) => (a as number) > (c as number) || (a === c && (b as number) >= (d as number))
const valueOf = <T>(seen: Observed<T>) => (seen.kind === 'value' ? seen.value : undefined)
const judge = <T>(seen: Observed<T>, good: (value: T) => boolean): Verdict =>
  seen.kind === 'value' ? (good(seen.value) ? 'match' : 'mismatch') : 'unknown'

export interface Evidence {
  observedAt: Date
  prior?: PodView
  /** What the pod itself reports. It can only add a contradiction, never fill a gap. */
  inPod?: { gpuName?: string; cudaVersion?: string }
}

export function classify(pod: PodView, config: PlacementConfig, evidence: Evidence) {
  const { placement } = pod
  const verdicts: Record<string, Verdict> = {}
  if (placement.computeKind === 'both') verdicts.computeKind = 'contradictory'
  else if (placement.computeKind === 'cpu') verdicts.gpuId = 'mismatch'
  else if (placement.computeKind === 'neither') verdicts.gpuId = 'unknown'
  else {
    verdicts.gpuId = valueOf(placement.gpuId) === config.gpuId ? 'match' : 'mismatch'
    verdicts.gpuCount = valueOf(placement.gpuCount) === config.gpuCount ? 'match' : 'mismatch'
  }
  verdicts.dataCenterId = judge(placement.dataCenterId, (id) => config.dataCenterIds.includes(id))
  if (placement.computeKind !== 'cpu') {
    const cuda = version(valueOf(placement.cudaVersion) ?? '')
    verdicts.cudaVersion = cuda ? (atLeast(cuda, version(config.minCuda) as number[]) ? 'match' : 'mismatch') : 'unknown'
  }
  verdicts.cloud = judge(placement.cloud, (cloud) => cloud === config.cloud)
  const cost = valueOf(pod.usdPerHour)
  verdicts.usdPerHour = cost === undefined || cost <= 0 ? 'unknown' : cost <= config.ceilingUsdPerHour ? 'match' : 'mismatch'

  for (const field of ['dataCenterId', 'gpuId', 'cudaVersion', 'cloud'] as const) {
    const before = evidence.prior && valueOf<string>(evidence.prior.placement[field])
    const after = valueOf<string>(placement[field])
    if (before !== undefined && after !== undefined && before !== after) verdicts[field] = 'contradictory'
  }
  const seenCuda = valueOf(placement.cudaVersion)
  const { cudaVersion, gpuName } = evidence.inPod ?? {}
  if (cudaVersion && seenCuda && String(version(cudaVersion)) !== String(version(seenCuda))) {
    verdicts.cudaVersion = 'contradictory'
  }
  if (gpuName && valueOf(placement.gpuId) && gpuName !== valueOf(placement.gpuId)) verdicts.gpuId = 'contradictory'

  return { state: stateOf(Object.values(verdicts), pod, config, evidence.observedAt), verdicts }
}

/** One definite mismatch decides even with other fields pending; at the deadline exactly, unknown is unavailable. */
function stateOf(seen: Verdict[], pod: PodView, config: PlacementConfig, at: Date): PlacementState {
  if (seen.includes('contradictory')) return 'CONTRADICTORY'
  if (seen.includes('mismatch')) return 'CONFIRMED-MISMATCH'
  if (!seen.includes('unknown')) return 'CONFIRMED-MATCH'
  return isLate(pod, config, at) ? 'UNAVAILABLE' : 'PENDING'
}

export function isLate(pod: PodView, config: PlacementConfig, at: Date): boolean {
  return at.getTime() >= pod.createdAt.getTime() + config.deadlineMinutes * 60_000
}
