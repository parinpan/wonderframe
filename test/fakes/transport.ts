import type { RunnerStatus, TransportManage, TransportRead } from '@wf/core'

/** An in-process runner that records what was asked of it. M1's commands use it; here it fixes the contract. */
export function fakeTransport() {
  const calls: string[] = []
  const note = <T>(name: string, value: T) => {
    calls.push(name)
    return Promise.resolve(value)
  }
  const idle: RunnerStatus = {
    state: 'READY',
    published: [],
    unacked: 0,
    timers: {},
    peaks: { vramMb: 0, ramMb: 0, diskMb: 0 },
  }
  const transport: TransportRead & TransportManage = {
    status: () => note('status', idle),
    have: () => note('have', new Set<string>()),
    upload: () => note('upload', undefined),
    claim: () => note('claim', 'claimed' as const),
    submit: () => note('submit', 'accepted' as const),
    pull: () => note('pull', []),
    ack: () => note('ack', undefined),
    cancel: () => note('cancel', undefined),
  }
  return { transport, calls }
}
