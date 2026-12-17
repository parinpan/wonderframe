import { defineConfig } from 'vitest/config'

/** Proofs that render, so they take minutes. `npm run check:full` runs them after everything else. */
export default defineConfig({
  test: { include: ['test/proofs/**/*.slow.ts'], testTimeout: 1_800_000, hookTimeout: 60_000, fileParallelism: false },
})
