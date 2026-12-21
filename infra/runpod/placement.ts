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

const cudaParts = (text: string) => {
  const parts = /^(\d+)\.(\d+)$/.exec(text)
  return parts ? [Number(parts[1]), Number(parts[2])] : undefined
}
const atLeast = ([a, b]: number[], [c, d]: number[]) =>
  (a as number) > (c as number) || (a === c && (b as number) >= (d as number))
const seenValue = <T>(seen: Observed<T>) => (seen.kind === 'value' ? seen.value : undefined)

function judge<T>(seen: Observed<T>, good: (value: T) => boolean): Verdict {
  if (seen.kind !== 'value') return 'unknown'
  return good(seen.value) ? 'match' : 'mismatch'
}

export interface Evidence {
  observedAt: Date
  prior?: PodView
  /** What the pod itself reports. It can only add a contradiction, never fill a gap. */
  inPod?: { gpuName?: string; cudaVersion?: string }
}

function judgeGpu({ placement }: PodView, config: PlacementConfig): Record<string, Verdict> {
  const { computeKind, gpuId, gpuCount } = placement
  if (computeKind === 'both') return { computeKind: 'contradictory' }
  if (computeKind === 'cpu') return { gpuId: 'mismatch' }
  if (computeKind === 'neither') return { gpuId: 'unknown' }
  return {
    gpuId: seenValue(gpuId) === config.gpuId ? 'match' : 'mismatch',
    gpuCount: seenValue(gpuCount) === config.gpuCount ? 'match' : 'mismatch',
  }
}

function judgeCuda(seen: Observed<string>, floor: string): Verdict {
  const found = cudaParts(seenValue(seen) ?? '')
  if (!found) return 'unknown'
  return atLeast(found, cudaParts(floor) as number[]) ? 'match' : 'mismatch'
}

function judgeCost(seen: Observed<number>, ceiling: number): Verdict {
  const cost = seenValue(seen)
  if (cost === undefined || cost <= 0) return 'unknown'
  return cost <= ceiling ? 'match' : 'mismatch'
}

/** Fields that two observations, or the pod's own report, give two different values. */
function contradictions({ placement, usdPerHour }: PodView, { prior, inPod }: Evidence): string[] {
  const changed = (['dataCenterId', 'gpuId', 'gpuCount', 'cudaVersion', 'cloud'] as const).filter((field) => {
    const before = prior && seenValue<string | number>(prior.placement[field])
    const after = seenValue<string | number>(placement[field])
    return before !== undefined && after !== undefined && before !== after
  })
  const found: string[] = [...changed]
  // A cost of zero or less is not yet a value.
  const priced = (pod?: PodView) => pod && Math.max(0, seenValue(pod.usdPerHour) ?? 0)
  const [before, now] = [priced(prior), priced({ placement, usdPerHour } as PodView)]
  if (before && now && before !== now) found.push('usdPerHour')
  const cuda = seenValue(placement.cudaVersion)
  if (inPod?.cudaVersion && cuda && String(cudaParts(inPod.cudaVersion)) !== String(cudaParts(cuda))) {
    found.push('cudaVersion')
  }
  const gpu = seenValue(placement.gpuId)
  if (inPod?.gpuName && gpu && inPod.gpuName !== gpu) found.push('gpuId')
  return found
}

export function classify(pod: PodView, config: PlacementConfig, evidence: Evidence) {
  const { placement } = pod
  const verdicts: Record<string, Verdict> = {
    ...judgeGpu(pod, config),
    dataCenterId: judge(placement.dataCenterId, (id) => config.dataCenterIds.includes(id)),
    cloud: judge(placement.cloud, (cloud) => cloud === config.cloud),
    usdPerHour: judgeCost(pod.usdPerHour, config.ceilingUsdPerHour),
  }
  if (placement.computeKind !== 'cpu') verdicts.cudaVersion = judgeCuda(placement.cudaVersion, config.minCuda)
  for (const field of contradictions(pod, evidence)) verdicts[field] = 'contradictory'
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
