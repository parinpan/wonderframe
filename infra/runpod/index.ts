import { type ProviderRead, WfError } from '@wf/core'

/** What M0 builds of this provider is offline: mapping and checks. The client that calls it arrives in M1. */
export const service = 'runpod'
export const keyVariable = 'RUNPOD_API_KEY'
export const SCHEMA_SHA256 = 'd804bceb517f15d04e1f189f5cb1cebf2c070ecfef784b492953e3d590554377'

export function createProvider(_key: string): ProviderRead {
  throw new WfError('WF-E-NOT-BUILT', 'the provider client is built in M1')
}
