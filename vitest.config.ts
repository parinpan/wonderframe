import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['test/**/*.test.ts', '{engine,extensions,profiles,projects}/*/test/**/*.test.ts'] },
})
