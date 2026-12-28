import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // A time zone with daylight saving time, so DST bugs would show up here.
    env: { TZ: 'Europe/Paris' },
  },
})
