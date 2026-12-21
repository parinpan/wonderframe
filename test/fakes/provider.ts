import type { PodView, ProviderManage, ProviderProvision, ProviderRead } from '@wf/core'

/** Records every call by name, so a test can say what a command reached. It holds every class of method. */
export function fakeProvider(pods: PodView[] = []) {
  const calls: string[] = []
  const note = <T>(name: string, value: T) => {
    calls.push(name)
    return Promise.resolve(value)
  }
  const provider: ProviderRead & ProviderManage & ProviderProvision = {
    id: 'fake',
    balance: () => note('balance', { usd: 42.18, prepaid: true, serverTime: new Date('2026-12-21T10:00:01Z') }),
    spendRate: () => note('spendRate', { currentUsdPerHour: 0 }),
    offers: () => note('offers', []),
    deployReserveUsd: (price) => price,
    list: () => note('list', pods),
    get: (id) => note('get', pods.find((pod) => pod.id === id) ?? ('absent' as const)),
    registryCredential: () => note('registryCredential', 'known' as const),
    billed: () => note('billed', 'pending' as const),
    terminate: () => note('terminate', 'accepted' as const),
    setStopAt: () => note('setStopAt', undefined),
    deleteQueued: () => note('deleteQueued', 'accepted' as const),
    create: () => note('create', { kind: 'unresolved' as const, reason: 'fake' }),
  }
  return { provider, calls }
}

export const READ_CALLS = ['balance', 'spendRate', 'offers', 'list', 'get', 'registryCredential', 'billed']
