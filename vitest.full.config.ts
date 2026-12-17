import { defineConfig } from 'vitest/config'

/** Whatever needs Blender or renders, so they take minutes. `npm run check:full` runs them after everything else. */
export default defineConfig({
  test: { include: ['test/**/*.slow.ts'], testTimeout: 1_800_000, hookTimeout: 60_000, fileParallelism: false },
})
