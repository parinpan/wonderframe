import type { CompiledPlan } from './compile'
import type { WorkUnit } from './keys'
import type { Decl, Shot } from './schemas'

/** A value, an explicit null, or an omitted key. */
export type Observed<T> = { kind: 'value'; value: T } | { kind: 'null' } | { kind: 'absent' }
export type PodState = 'starting' | 'running' | 'stopped' | 'error' | 'gone'
export type PlacementState = 'CONFIRMED-MATCH' | 'CONFIRMED-MISMATCH' | 'PENDING' | 'UNAVAILABLE' | 'CONTRADICTORY'

export interface PodView {
  id: string
  state: PodState
  providerStatus: string
  env: Record<string, string>
  createdAt: Date
  startedAt: Date | null
  stopAt: Date | null
  locked: boolean
  usdPerHour: Observed<number>
  placement: {
    computeKind: 'gpu' | 'cpu' | 'both' | 'neither'
    gpuId: Observed<string>
    gpuCount: Observed<number>
    dataCenterId: Observed<string>
    cudaVersion: Observed<string>
    cloud: Observed<'SECURE' | 'COMMUNITY'>
  }
  config: {
    image: string
    args: string
    cmd: Observed<string[]>
    entrypoint: Observed<string[]>
    ports: string[]
    /** A credential id, never a credential. */
    registry: string | null
  }
  faultEvidence: { restartCount: number; lastExitCode: number | null }
  ssh: { host: string; port: number } | null | 'not-in-listing'
}

export interface Offer {
  gpu: string
  dataCenterId: string
  usdPerHour: number
}

/** Observation only; every command class but offline. */
export interface ProviderRead {
  /** Namespaces the ledger. */
  id: string
  balance(): Promise<{ usd: number; prepaid: boolean; serverTime: Date }>
  spendRate(): Promise<{ currentUsdPerHour: number }>
  offers(gpu: string, dataCenterIds: string[]): Promise<Offer[]>
  deployReserveUsd(livePriceUsdPerHour: number): number
  list(): Promise<PodView[] | { incomplete: true }>
  get(id: string): Promise<PodView | 'absent'>
  registryCredential(id: string): Promise<'known' | 'unknown' | 'unreadable'>
  billed(id: string): Promise<{ usd: number; ms: number } | 'pending'>
}

export interface ProviderManage {
  terminate(id: string): Promise<'accepted' | 'absent'>
  setStopAt(id: string, at: Date): Promise<void>
  deleteQueued(id: string): Promise<'accepted' | 'absent'>
}

/** The exact request that was persisted before it was sent. */
export interface PersistedCreate {
  body: string
  idempotencyKey: string
}

export type CreateOutcome =
  | { kind: 'created'; pod: PodView }
  | { kind: 'refused'; status: 400 | 422 }
  | { kind: 'unresolved'; reason: string }

/** Obtainable only inside provision(), which arrives in M1. */
export interface ProviderProvision {
  create(request: PersistedCreate): Promise<CreateOutcome>
}

export type ImageState = 'candidate' | 'qualified' | 'rejected'
export type Purpose = 'work' | 'qualify' | 'experiment'

export type SnapshotId = string
export type JobId = string

export interface RunnerStatus {
  state: 'BOOTING' | 'READY' | 'RUNNING' | 'HOLDING' | 'FAULTY'
  job?: JobId
  published: { name: string; sha256: string; cleared: boolean }[]
  unacked: number
  timers: Record<string, number>
  peaks: { vramMb: number; ramMb: number; diskMb: number }
}

export interface JobSpec {
  id: JobId
  project: string
  snapshot: SnapshotId
  digest: string
  fingerprints: Record<string, string>
  units: WorkUnit[]
  expected: Record<string, string[]>
  holdSeconds: number
}

export interface VerifiedFile {
  name: string
  sha256: string
}

export interface TransportRead {
  status(): Promise<RunnerStatus>
}

export interface TransportManage {
  have(snapshot: SnapshotId): Promise<Set<string>>
  upload(snapshot: SnapshotId, files: string[]): Promise<void>
  claim(job: JobId, until: Date): Promise<'claimed' | 'busy'>
  submit(job: JobSpec): Promise<'accepted' | 'already-accepted' | 'busy'>
  pull(job: JobId, names: string[], into: string): Promise<VerifiedFile[]>
  ack(job: JobId, sha256s: string[]): Promise<void>
  cancel(job: JobId): Promise<void>
}

export interface Capability {
  id: string
  /** An open kind, checked against what the workflow binds. */
  provides: readonly string[]
  settings?: Record<string, Decl>
  units(plan: CompiledPlan): WorkUnit[]
  window?(shot: Shot): { before: number; after: number; history?: 'shot-start' | 'simulation-start' }
  processWarmUp?: { frame: 'shot-start' }
  verify?: { output: string; command: string[] }[]
  deviceEvidence?: { command: string[] }
  runtime: { commands: Record<string, string[]>; fingerprint: string[]; ready?: string[]; health?: string[] }
}
