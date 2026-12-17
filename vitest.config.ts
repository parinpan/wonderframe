import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.{ts,tsx}', '{engine,extensions,profiles,projects}/*/test/**/*.test.{ts,tsx}'],
  },
})
